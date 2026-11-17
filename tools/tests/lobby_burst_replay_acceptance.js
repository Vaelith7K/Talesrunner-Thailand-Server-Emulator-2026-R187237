// Task 13 Increment 22 — acceptance suite for tools/gen_lobby_burst_replay.js.
//
// WHY THIS SUITE EXISTS. The replay register is the instrument the owner's activation decision is
// supposed to rest on: for each of the 15 raw wires the captured R187237 client really sent, it states
// what the shipped dispatcher does today and what it would do with the candidate set approved. A
// generated artifact nobody re-derives is a claim, not evidence — and this increment already caught
// three ways this instrument could lie (see E below), all found by writing out what an independent
// reader would compute. So this suite re-derives every column from the same six authorities the tool
// reads — capture, client CSV, manifest, Opcodes enum, dispatcher text, packet serializers — with its
// OWN parsers, and requires the artifact to agree row by row and cell by cell.
//
// WHAT IS ASSERTED, IN ORDER OF THE FAILURE IT CLOSES:
//   A  the row set IS the committed capture (a wire the client never sent cannot appear, a sent wire
//      cannot be missing, and the per-wire occurrence weight and body lengths are re-counted);
//   B  the candidate claim set is the cited register's (no pair is invented, and the artifact states
//      the same six pairs the tool declares);
//   C  every derived column — manifest join, enum aliases, case labels, outcomes, the pre-login
//      chain, the handler names and the reply opcodes — is recomputed here and must match;
//   D  the shipped tree is the tree the authorization says it is — both lists, both gates, the
//      descriptor permissions, and the header restating what was measured — and the tool only ever
//      writes the path it is handed;
//   E  the artifact is reproducible, byte-identical to a fresh run, and the three instrument defects
//      fixed in this increment stay fixed (fall-through attribution, per-class serializer opcode, and
//      the carry-over claim about 858->653).
//
// SAFETY. Runs write into os.tmpdir() only. The shipped table is read and hashed before and after the
// whole suite; a moved byte fails the run. Nothing here activates a mapping, populates an approval
// list, opens a translation gate, grants an activation permission, starts a client or a server, opens
// a socket, sends a packet, reads a payload byte, touches a database or produces a capture.
//
// Mutation-control hook: I22_REPLAY=<path> points the suite at a scratch copy of the generator, so
// tools/run_increment22_mutation_controls.sh can prove each check is load-bearing. The copy must sit
// at <mirror>/tools/ inside a mirror whose AgentServer/, csv/ and capture authorities are byte-copies
// of the real ones; with the variable unset the suite exercises the shipped tool.
//
// Usage: node tools/tests/lobby_burst_replay_acceptance.js
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const REPLAY = process.env.I22_REPLAY
	? path.resolve(process.env.I22_REPLAY)
	: path.join(ROOT, 'tools', 'gen_lobby_burst_replay.js');
const COMMITTED = path.join(ROOT, 'reports', 'Task12', 'Task13', 'Task13_Increment22_LobbyBurstReplay.tsv');
const TABLE = path.join(ROOT, 'AgentServer', 'AgentServer.Structuring.Opcode', 'R187237OpcodeTable.cs');
const CAPTURE = 'reports/Task12/evidence/capture_records.tsv';
const CLIENT_CSV = 'csv/trgame_unpacked_opcode.csv';
const ENUM_CS = 'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs';
const DISPATCH = 'AgentServer/AgentServer.Network.Connection/ClientConnection.cs';
const REGISTER = 'AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs';
const SEND_DIR = 'AgentServer/AgentServer.Packet.Send';
const REJECT_GE = 8192;

const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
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
// Independent of the tool: what the client sent, per wire, counted here.
const sentByWire = new Map();
for (const line of capLines.slice(1)) {
	const c = line.split('\t');
	if (c[capCol('direction')] !== 'C->S') continue;
	const w = Number(c[capCol('wire_raw')]);
	if (!Number.isInteger(w)) continue;
	if (!sentByWire.has(w)) sentByWire.set(w, { rows: 0, lens: new Set() });
	const e = sentByWire.get(w);
	e.rows++;
	const len = Number(c[capCol('pkt_len')]);
	if (Number.isInteger(len)) e.lens.add(len);
}
const clientName = new Map();
for (const line of read(CLIENT_CSV).split('\n').slice(1)) {
	const p = line.split(',');
	if (p.length >= 2 && /^\d+$/.test(p[0])) clientName.set(Number(p[0]), p[1]);
}
const manifestRows = [];
for (const m of read('AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs')
	.matchAll(/new Entry\(\s*"([A-Za-z0-9_]+)"\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g)) {
	manifestRows.push({ name: m[1], raw: Number(m[2]), logical: Number(m[3]) });
}
const manifestAtRaw = new Map();
for (const e of manifestRows) {
	if (!manifestAtRaw.has(e.raw)) manifestAtRaw.set(e.raw, []);
	manifestAtRaw.get(e.raw).push(e);
}
const enumSrc = read(ENUM_CS);
const enumValue = new Map();
for (const m of enumSrc.matchAll(/^\s*([A-Za-z0-9_]+)\s*=\s*(\d+)\s*,?\s*$/gm)) {
	if (!enumValue.has(m[1])) enumValue.set(m[1], Number(m[2]));
}
const namesAtValue = new Map();
for (const [name, value] of enumValue) {
	if (!namesAtValue.has(value)) namesAtValue.set(value, []);
	namesAtValue.get(value).push(name);
}
const aliasesOf = v => (namesAtValue.get(v) || []);

// The dispatcher, sliced the same way the tool must slice it: the outer switch, and every fall-through
// group of labels sharing the body under its last label. Written from scratch so the tool's own group
// detection is being compared against a second implementation rather than trusted.
const dispatchSrc = read(DISPATCH);
const switchAt = dispatchSrc.indexOf('switch ((Opcodes)num)', dispatchSrc.indexOf('byte b = packetReader.Buffer'));
assert.ok(switchAt > 0, 'the outer dispatch switch is not where the tool says it is');
const dispatchBody = dispatchSrc.slice(switchAt);
const labels = [...dispatchBody.matchAll(/\bcase\s+Opcodes\.([A-Za-z0-9_]+)\s*:/g)];
const casedNames = new Set(labels.map(m => m[1]));
const bodyFor = new Map();
for (let i = 0; i < labels.length; i++) {
	let last = i;
	const spacingOnly = t => t.replace(/\/\/[^\r\n]*/g, '').trim().length === 0;
	while (last + 1 < labels.length
		&& spacingOnly(dispatchBody.slice(labels[last].index + labels[last][0].length, labels[last + 1].index))) last++;
	const from = labels[last].index + labels[last][0].length;
	const to = last + 1 < labels.length ? labels[last + 1].index : dispatchBody.length;
	const body = dispatchBody.slice(from, to);
	for (let k = i; k <= last; k++) if (!bodyFor.has(labels[k][1])) bodyFor.set(labels[k][1], body);
	i = last;
}
const preloginLine = dispatchSrc.match(/if \(!CurrentAccount\.isLogin && num !=[^\r\n]*/);
assert.ok(preloginLine, 'the pre-login allowlist chain is gone from ClientConnection.cs');
const preloginAllowed = new Set([...preloginLine[0].matchAll(/Opcodes\.([A-Za-z0-9_]+)/g)].map(m => m[1]));

// Reply serializers, per CLASS rather than per file (the second defect fixed this increment).
const csFiles = [];
(function walk(dir) {
	for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
		if (e.name === 'bin' || e.name === 'obj' || e.name === '.git') continue;
		if (e.isDirectory()) walk(path.posix.join(dir.replace(/\\/g, '/'), e.name));
		else if (e.name.endsWith('.cs')) csFiles.push(path.posix.join(dir.replace(/\\/g, '/'), e.name));
	}
})('AgentServer');
const stampOf = new Map(); // class -> { opcodeName | null, wireParam, literal }
for (const rel of csFiles) {
	if (!rel.startsWith(SEND_DIR)) continue;
	const src = read(rel);
	for (const m of src.matchAll(/\bclass\s+([A-Za-z0-9_]+)[^{};]*\{/g)) {
		if (stampOf.has(m[1])) continue;
		let depth = 0;
		let end = src.length;
		const open = m.index + m[0].length - 1;
		for (let i = open; i < src.length; i++) {
			if (src[i] === '{') depth++;
			else if (src[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
		}
		const body = src.slice(open, end);
		const op = body.match(/WriteOP\(\s*Opcodes\.([A-Za-z0-9_]+)/);
		// "literal" is the third shape a reply class can stamp with: a bare number in the opcode slot, which
		// names nothing in the enum, so no instrument can call it a logical opcode. It is captured here so C06
		// can prove that is why a row reads UNRESOLVED instead of taking the label on trust.
		const literal = body.match(/Write\(\s*\(ushort\)\s*(\d+)\s*\)/);
		stampOf.set(m[1], {
			opcodeName: op ? op[1] : null,
			wireParam: /Write\(\s*\(ushort\)\s*[A-Za-z_]/.test(body),
			literal: literal ? Number(literal[1]) : null
		});
	}
}
const fileCache = new Map();
function readCached(rel) {
	if (!fileCache.has(rel)) fileCache.set(rel, read(rel));
	return fileCache.get(rel);
}
// A name is only a claim if some class of that receiver actually declares the method somewhere in the
// product: the walk resolves a bare call by uniqueness, so this is the check that a duplicated method
// name was not silently picked.
const declaresMethod = (cls, method) => csFiles.some(rel => {
	const src = readCached(rel);
	return new RegExp(`\\bclass\\s+${cls}\\b`).test(src) && new RegExp(`\\b${method}\\s*\\(`).test(src);
});
// The pairs the tool claims to replay, read out of its own source so the artifact is checked against
// the claim rather than against a copy of it kept here.
const replaySrc = fs.readFileSync(REPLAY, 'utf8');
const rxBlock = replaySrc.slice(replaySrc.indexOf('const CANDIDATE_RX = ['), replaySrc.indexOf('const CANDIDATE_TX = ['));
const txBlock = replaySrc.slice(replaySrc.indexOf('const CANDIDATE_TX = ['), replaySrc.indexOf('const candidateRx'));
const toolRx = [...rxBlock.matchAll(/raw:\s*(\d+)\s*,\s*logical:\s*(\d+)/g)].map(m => [Number(m[1]), Number(m[2])]);
const toolTx = new Map([...txBlock.matchAll(/logical:\s*(\d+)\s*,\s*raw:\s*(\d+)/g)].map(m => [Number(m[1]), Number(m[2])]));
const registerRx = new Map([...read(REGISTER).matchAll(/\bRx\(\s*(\d+)\s*,\s*(\d+)\s*,\s*"([^"]+)"/g)]
	.map(m => [Number(m[1]), [Number(m[2]), m[3]]]));

// ---------------------------------------------------------------- the artifact under test

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inc22-replay-accept-'));
const gen = out => execFileSync(process.execPath, [REPLAY, out], { encoding: 'utf8', cwd: ROOT });
gen(path.join(tmp, 'r1.tsv'));
const run2 = gen(path.join(tmp, 'r2.tsv'));
const text = fs.readFileSync(path.join(tmp, 'r1.tsv'), 'utf8').replace(/\r\n/g, '\n');
const commentLines = text.split('\n').filter(l => l.startsWith('#'));
const dataLines = text.split('\n').filter(l => l.length && !l.startsWith('#'));
const header = dataLines[0].split('\t');
const rows = dataLines.slice(1).map(l => {
	const c = l.split('\t');
	const o = { __line: l };
	header.forEach((h, i) => { o[h] = c[i]; });
	return o;
});

// =========================================================== A — the burst is the capture's

console.log('--- A: the register is keyed to the committed capture, not to a remembered list');
check('A01 the burst rows x 23 columns with the documented header', () => {
	assert.strictEqual(header.length, 23, `header has ${header.length} columns`);
	assert.deepStrictEqual(header, ['raw_wire', 'capture_rows', 'distinct_src_bytes', 'capture_sources',
		'client_csv_name', 'manifest_pair', 'manifest_name', 'prelogin_allow_today', 'today_enum_at_raw',
		'today_rx_basis', 'today_cased', 'today_handler', 'today_outcome', 'candidate_rx', 'candidate_purpose',
		'after_rx_logical', 'after_rx_cased', 'after_rx_handler', 'prelogin_allow_after_rx',
		'after_rx_outcome', 'reply_walk', 'reply_packets', 'reason_codes']);
	assert.strictEqual(rows.length, sentByWire.size, 'row count must equal the distinct C->S wires');
	// The 15 wires the owner read in the Increment 22 packet stay a floor: a capture refresh may add a
	// wire, and A02 then demands the register follow it, but it may never silently drop one. The count is
	// not pinned to 15 because the live session added traffic the register must show.
	const increment22Wires = [1, 8, 10, 15, 17, 111, 217, 363, 780, 858, 1004, 1599, 1761, 1800, 2306];
	for (const w of increment22Wires)
		assert.ok(rows.some(r => Number(r.raw_wire) === w), `wire ${w} of the Increment 22 burst is gone`);
	assert.ok(rows.length >= increment22Wires.length, 'the register cannot hold fewer wires than the burst it started from');
});
check('A02 the wire set equals the capture exactly (nothing inferred, nothing dropped)', () => {
	assert.deepStrictEqual(rows.map(r => Number(r.raw_wire)),
		[...sentByWire.keys()].sort((a, b) => a - b));
});
check('A03 per-wire capture_rows and distinct_src_bytes re-counted from the artifact', () => {
	for (const r of rows) {
		const e = sentByWire.get(Number(r.raw_wire));
		assert.ok(e, `wire ${r.raw_wire} is not in the capture`);
		assert.strictEqual(Number(r.capture_rows), e.rows, `wire ${r.raw_wire} row count`);
		assert.strictEqual(r.distinct_src_bytes, [...e.lens].sort((a, b) => a - b).join('+') || 'unknown',
			`wire ${r.raw_wire} length set`);
	}
});
check('A04 client_csv_name is the CSV\'s own name for that wire', () => {
	for (const r of rows) {
		assert.strictEqual(r.client_csv_name, clientName.get(Number(r.raw_wire)) || 'NO_CLIENT_ROW',
			`wire ${r.raw_wire} client name`);
	}
});
check('A05 every observed wire is below the >=8192 dispatcher reject', () => {
	assert.ok(rows.every(r => Number(r.raw_wire) < REJECT_GE));
	assert.ok(rows.every(r => !r.reason_codes.includes('REJECTED_BY_8192_GUARD')));
	const maxRaw = Math.max(...manifestRows.map(e => e.raw));
	assert.strictEqual(maxRaw, 2498, 'the manifest\'s largest raw wire is quoted in the header, so pin it');
	assert.ok(commentLines.some(l => l.includes(`largest raw wire anywhere in`)),
		'the header must state why the reject ceiling is not a Lobby blocker');
});

// =========================================================== B — the claim set is the register's

console.log('--- B: the candidate pairs are cited register rows, and the artifact says the tool\'s own set');
check('B01 the six RX claims are all Rx(...) descriptors of LoginPathRegister', () => {
	assert.strictEqual(toolRx.length, 6, `the tool declares ${toolRx.length} RX pairs`);
	for (const [raw, logical] of toolRx) {
		assert.ok(registerRx.has(raw), `Rx(${raw}, ...) is not in the register`);
		assert.strictEqual(registerRx.get(raw)[0], logical, `register Rx(${raw}) targets ${registerRx.get(raw)[0]}, not ${logical}`);
	}
});
check('B02 the candidate_rx column carries exactly those six pairs and nothing else', () => {
	const inArtifact = rows.filter(r => r.candidate_rx !== 'NONE').map(r => r.candidate_rx);
	assert.deepStrictEqual(inArtifact.sort(), toolRx.map(p => `${p[0]}->${p[1]}`).sort());
});
check('B03 candidate_purpose is a substring of the register\'s own descriptor name', () => {
	for (const r of rows.filter(x => x.candidate_rx !== 'NONE')) {
		const raw = Number(r.candidate_rx.split('->')[0]);
		assert.ok(registerRx.get(raw)[1].includes(r.candidate_purpose),
			`"${r.candidate_purpose}" is not part of the register name for raw ${raw}`);
	}
});
check('B04 the TX claim set is the two reply pairs MASTER TASK section 1 allows together', () => {
	// Both sides sorted: Array.prototype.sort is lexicographic, and the point is set equality, not order.
	assert.deepStrictEqual([...toolTx].map(([l, r]) => `${l}->${r}`).sort(), ['1555->71', '815->377']);
	// The tool's own comment names 914 to explain the exclusion, so the source text is not the claim;
	// the two candidate literals and every pair the artifact publishes are.
	assert.ok(!/914/.test(rxBlock + txBlock),
		'Divination 71->914 must not enter this instrument: it turns 1555->71 into a two-hop chain');
	for (const r of rows) {
		assert.ok(!r.candidate_rx.endsWith('->914'), `row ${r.raw_wire} claims an RX pair onto 914`);
		assert.ok(!r.reply_packets.includes('->914'), `row ${r.raw_wire} resolves a reply onto the Divination wire`);
	}
});

// =========================================================== C — every column re-derived

console.log('--- C: each column re-derived from the authorities');
check('C01 manifest_pair / manifest_name re-derived from the 735-entry table', () => {
	assert.strictEqual(manifestRows.length, 735);
	for (const r of rows) {
		const e = manifestAtRaw.get(Number(r.raw_wire)) || [];
		assert.strictEqual(r.manifest_pair, e.length ? e.map(x => `${x.raw}->${x.logical}`).join('|') : 'ABSENT',
			`wire ${r.raw_wire} manifest pair`);
		assert.strictEqual(r.manifest_name, e.length ? e.map(x => x.name).join('|') : 'ABSENT',
			`wire ${r.raw_wire} manifest name`);
	}
});
// The number the shipped dispatcher really judges each observed wire on, derived here rather than read
// back from the artifact: the gate and the approval list are two files, and a column that says "today"
// has to follow whichever of them the shipped resolve consults.
const shippedRxGate = (() => {
	const m = /public static bool EnableRxTranslation = (true|false);/.exec(read('AgentServer/AgentServer/Conf.cs'));
	assert.ok(m, 'no EnableRxTranslation declaration in Conf.cs, so no row can be judged on a basis');
	return m[1] === 'true';
})();
const rxDeclaration = /ApprovedRxEntries = ([^;]*);/.exec(fs.readFileSync(TABLE, 'utf8').replace(/\r\n/g, '\n'));
assert.ok(rxDeclaration, 'no ApprovedRxEntries declaration in the shipped table, so no row can be judged on a basis');
const shippedRxByRaw = new Map([...rxDeclaration[1].matchAll(
	/KeyValuePair<\s*ushort,\s*ushort\s*>\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)/g)]
	.map(m => [Number(m[1]), Number(m[2])]));
const basisOf = w => (shippedRxGate && shippedRxByRaw.has(w) ? shippedRxByRaw.get(w) : w);

check('C02 today_enum_at_raw / today_rx_basis / today_cased re-derived from the enum and the case labels', () => {
	for (const r of rows) {
		const w = Number(r.raw_wire);
		const names = aliasesOf(w);
		assert.strictEqual(r.today_enum_at_raw, names.length ? names.join('|') : 'NOT_AN_ENUM_VALUE',
			`wire ${w} enum aliases`);
		assert.strictEqual(r.today_rx_basis, basisOf(w) === w ? 'RAW' : `APPROVED_RX(->${basisOf(w)})`,
			`wire ${w} today_rx_basis`);
		const cased = aliasesOf(basisOf(w)).filter(n => casedNames.has(n));
		assert.strictEqual(r.today_cased, cased.length ? 'YES' : 'NO', `wire ${w} today_cased`);
		assert.strictEqual(r.after_rx_logical, String(r.candidate_rx === 'NONE' ? w
			: Number(r.candidate_rx.split('->')[1])), `wire ${w} after_rx_logical`);
		const afterNames = aliasesOf(Number(r.after_rx_logical));
		assert.strictEqual(r.after_rx_cased, afterNames.some(n => casedNames.has(n)) ? 'YES' : 'NO',
			`wire ${w} after_rx_cased`);
	}
});
check('C03 today_outcome / after_rx_outcome follow from the manifest join and the labels', () => {
	const count = { ANSWERED_TODAY_IDENTITY: 0, APPROVED_RX_TODAY: 0, APPROVED_RX_NOT_CASED_TODAY: 0, MISDISPATCH_TODAY: 0, IGNORED_TODAY: 0 };	for (const r of rows) {
		const w = Number(r.raw_wire);
		const approved = shippedRxGate && shippedRxByRaw.has(w);
		const names = aliasesOf(basisOf(w)).filter(n => casedNames.has(n));
		const e = manifestAtRaw.get(w) || [];
		const today = approved
			? (names.length ? 'APPROVED_RX_TODAY' : 'APPROVED_RX_NOT_CASED_TODAY')
			: names.length
				? (e.length && e.every(x => x.raw === x.logical) ? 'ANSWERED_TODAY_IDENTITY' : 'MISDISPATCH_TODAY')
				: 'IGNORED_TODAY';
		assert.strictEqual(r.today_outcome, today, `wire ${w} today_outcome`);
		count[today]++;
		if (approved) {
			assert.ok(r.reason_codes.includes('APPROVED_RX_TODAY') === (today === 'APPROVED_RX_TODAY'),
				`wire ${w} approved row carries MISDISPATCH_TODAY, which is a claim about an unapproved arrival`);
			assert.ok(!r.reason_codes.includes('MISDISPATCH_TODAY') || today !== 'APPROVED_RX_TODAY',
				`wire ${w} reaches its approved handler yet is still called a misdispatch`);
		}
		const cand = r.candidate_rx !== 'NONE';
		const after = !cand
			? (today === 'MISDISPATCH_TODAY' ? 'UNCHANGED_MISDISPATCH_TODAY'
				: today === 'IGNORED_TODAY' ? 'UNCHANGED_IGNORED' : 'UNCHANGED_ANSWERED')
			: (r.after_rx_cased === 'YES' ? 'REACHES_CASED_HANDLER' : 'STILL_IGNORED_AFTER_RX');
		assert.strictEqual(r.after_rx_outcome, after, `wire ${w} after_rx_outcome`);
	}
	// The approved bucket follows the shipped approval state and the capture, so it stays a derived number.
	const approvedInBurst = shippedRxGate ? [...shippedRxByRaw.keys()].filter(w => sentByWire.has(w)).length : 0;
	assert.strictEqual(count.APPROVED_RX_TODAY + count.APPROVED_RX_NOT_CASED_TODAY, approvedInBurst,
		`the approved buckets hold ${count.APPROVED_RX_TODAY + count.APPROVED_RX_NOT_CASED_TODAY} wire(s), the shipped pairs seen in the burst number ${approvedInBurst}`);
	// The two buckets that are findings about the SHIPPED dispatcher are pinned by membership, not by a
	// count. The population is every C->S wire the retained capture shows, and a capture refresh is allowed
	// to add wires; what it is not allowed to do is add or remove a wire from a finding bucket without this
	// row naming it. Both lists below are the re-pin after the Task 14.7 capture re-render (the corpus went
	// from the single retained session to the rotated live dumps, 139 observed wires); the five Increment 22
	// identity wires (1, 8, 10, 15, 17) and the two Increment 22 misdispatches (111, 363) are still the first
	// members of their lists, so nothing that was a finding has quietly stopped being one.
	const identityWires = rows.filter(r => r.today_outcome === 'ANSWERED_TODAY_IDENTITY').map(r => Number(r.raw_wire)).sort((a, b) => a - b);
	assert.deepStrictEqual(identityWires, [1, 8, 10, 15, 17, 1811, 2169, 2170, 2177, 2218, 2298, 2300],
		`the identity-answered wires are ${identityWires.join(', ')}`);
	assert.strictEqual(count.APPROVED_RX_NOT_CASED_TODAY, 0, 'approved pair arriving on an uncased logical');
	const misdispatchWires = rows.filter(r => r.today_outcome === 'MISDISPATCH_TODAY').map(r => Number(r.raw_wire)).sort((a, b) => a - b);
	assert.deepStrictEqual(misdispatchWires, [111, 363, 406, 542, 801, 862, 983, 1122, 1129, 1192, 1203, 1306, 1347, 1560, 1615, 1804, 1814],
		`the misdispatching wires are ${misdispatchWires.join(', ')}`);
	measure(`C03a re-pinned buckets: ${identityWires.length} answered-today(identity), ${misdispatchWires.length} misdispatch, `
		+ `${count.APPROVED_RX_TODAY + count.APPROVED_RX_NOT_CASED_TODAY} approved, ${count.IGNORED_TODAY} ignored over ${rows.length} observed wires`);
	assert.strictEqual(count.ANSWERED_TODAY_IDENTITY + count.APPROVED_RX_TODAY + count.APPROVED_RX_NOT_CASED_TODAY
		+ count.MISDISPATCH_TODAY + count.IGNORED_TODAY, rows.length,
		'every observed wire lands in exactly one today_outcome bucket');
	for (const [raw, logical] of shippedRxByRaw) {
		if (!sentByWire.has(raw)) continue;
		const r = rows.find(x => Number(x.raw_wire) === raw);
		assert.strictEqual(r.today_rx_basis, `APPROVED_RX(->${logical})`,
			`approved raw ${raw} is in the burst but its row is judged on the raw basis`);
	}
	const acct = commentLines.find(l => l.startsWith('# Accounting:'));
	assert.ok(acct && acct.includes(`${count.ANSWERED_TODAY_IDENTITY} answered-today(identity) + ${count.APPROVED_RX_TODAY} answered-through-an-approved-pair + ${count.MISDISPATCH_TODAY} misdispatch + ${count.IGNORED_TODAY} ignored = ${rows.length}`),
		`the header accounting line must restate these counts, found: ${acct}`);
});
check('C04 the pre-login chain is judged on the resolved number, alias-aware, both sides', () => {
	let differing = 0;
	for (const r of rows) {
		for (const [col, value] of [['prelogin_allow_today', basisOf(Number(r.raw_wire))], ['prelogin_allow_after_rx', Number(r.after_rx_logical)]]) {
			const allowed = aliasesOf(value).some(n => preloginAllowed.has(n));
			assert.strictEqual(r[col], allowed ? 'YES' : 'NO', `wire ${r.raw_wire} ${col}`);
		}
		if (r.prelogin_allow_today !== r.prelogin_allow_after_rx) differing++;
	}
	// The ceiling, stated rather than hidden: no wire in this corpus is answered differently by the two
	// bases, so the after-RX half of this check is a rule re-derivation and not yet an observed difference.
	measure(`C04a ${differing} of ${rows.length} rows have the two pre-login bases disagree, so the after-RX half is unexercised by this capture`);
});
check('C05 every handler named by the register is a real method called from that case body', () => {
	const claimed = [];
	for (const r of rows) {
		for (const [col, names] of [['today_handler', aliasesOf(basisOf(Number(r.raw_wire))).filter(n => casedNames.has(n))],
			['after_rx_handler', aliasesOf(Number(r.after_rx_logical)).filter(n => casedNames.has(n))]]) {
			if (r[col] === 'none') { assert.strictEqual(names.length, 0, `wire ${r.raw_wire} ${col} names a handler for an uncased wire`); continue; }
			const tokens = r[col].split('|');
			assert.strictEqual(tokens.length, names.length, `wire ${r.raw_wire} ${col} has ${tokens.length} tokens for ${names.length} cased names`);
			names.forEach((n, i) => {
				const body = bodyFor.get(n) || '';
				const token = tokens[i];
				claimed.push(token);
				if (token === '(inline)' || token === '(inline send)') {
					assert.ok(!/\b[A-Z]\w*(Handle|HandleBase)\.\w+\s*\(/.test(body),
						`wire ${r.raw_wire} ${col}: "${n}" calls ${token} but its body has a handler call`);
					if (token === '(inline)') assert.ok(!/SendAsync\(\s*new\s/.test(body),
						`wire ${r.raw_wire} ${col}: "${n}" sends inline yet is labelled (inline)`);
					return;
				}
				const [cls, method] = token.split('.');
				assert.ok(cls && method && !method.includes('.'), `wire ${r.raw_wire} ${col}: "${token}" is not Class.Method`);
				const calledDirectly = body.includes(`${cls}.${method}(`);
				const calledOwnClass = cls === 'ClientConnection' && new RegExp(`\\b${method}\\s*\\(`).test(body);
				assert.ok(calledDirectly || calledOwnClass,
					`wire ${r.raw_wire} ${col}: the body of case ${n} never calls ${token}`);
				assert.ok(declaresMethod(cls, method), `${token} is not declared by any class ${cls} in AgentServer`);
			});
		}
	}
	measure(`C05 verified ${claimed.length} handler claims against the dispatcher text`);
});
check('C06 reply_packets tokens re-derived from the class that stamps them', () => {
	let tokens = 0;
	const literalUnresolved = [];
	for (const r of rows) {
		if (r.reply_packets === 'none') continue;
		for (const token of r.reply_packets.split(' ')) {
			tokens++;
			const unresolved = token.match(/^([A-Za-z0-9_]+):UNRESOLVED$/);
			if (unresolved) {
				// The generator's own rule for this label is "no enum-qualified WriteOP and no wire-parameter
				// write", so that is what has to be proven here, not merely "the class is declared somewhere".
				// The earlier draft asked whether the class existed at all, which every class under Packet.Send
				// does: it read as a violation for CashPointAck, whose stamp is the bare literal 2382. A class
				// that DOES carry a resolvable stamp yet arrives here is a real walk defect, so it still fails.
				const st = stampOf.get(unresolved[1]);
				assert.ok(st, `${token}: ${unresolved[1]} is not declared as a class under ${SEND_DIR}`);
				assert.strictEqual(st.opcodeName, null, `${token}: ${unresolved[1]} stamps ${st.opcodeName}, so it was not unresolved`);
				assert.strictEqual(st.wireParam, false, `${token}: ${unresolved[1]} takes its wire from its caller, so it belongs in the PACKED branch`);
				literalUnresolved.push(`${unresolved[1]}${st.literal === null ? ':NO_STAMP_AT_ALL' : '=' + st.literal}`);
				continue;
			}
			const byp = token.match(/^([A-Za-z0-9_]+)=PACKED\((\d+(?:\+\d+)*|DYNAMIC)\)\/TX-BYPASS$/);
			if (byp) {
				const st = stampOf.get(byp[1]);
				assert.ok(st, `${token}: ${byp[1]} is not a class in ${SEND_DIR}`);
				assert.ok(!st.opcodeName && st.wireParam, `${token}: ${byp[1]} stamps an opcode, so it is not a wire-parameter shim`);
				if (byp[2] !== 'DYNAMIC') {
					for (const lit of byp[2].split('+')) {
						assert.ok(csFiles.some(f => readCached(f).includes(`new ${byp[1]}(${lit}`)),
							`${token}: no send site constructs ${byp[1]} with the literal ${lit}`);
					}
				}
				continue;
			}
			const m = token.match(/^([A-Za-z0-9_]+)=([A-Za-z0-9_]+)\/(\d+)->(\d+|TX_NOT_APPROVED)$/);
			assert.ok(m, `unrecognised reply token "${token}" (row ${r.raw_wire})`);
			const [, cls, opcodeName, logicalText, wireText] = m;
			const st = stampOf.get(cls);
			assert.ok(st, `${token}: ${cls} has no class declaration under ${SEND_DIR}`);
			assert.strictEqual(st.opcodeName, opcodeName, `${token}: class ${cls} stamps ${st.opcodeName}, not ${opcodeName}`);
			assert.strictEqual(enumValue.get(opcodeName), Number(logicalText), `${token}: ${opcodeName} is not ${logicalText} in Opcodes.cs`);
			const approved = toolTx.get(Number(logicalText));
			assert.strictEqual(wireText, approved === undefined ? 'TX_NOT_APPROVED' : String(approved),
				`${token}: TX resolution against the candidate set is wrong`);
		}
	}
	measure(`C06 verified ${tokens} reply tokens against the serializers, the enum and the candidate TX set`);
	measure(`C06a ${literalUnresolved.length} of them read UNRESOLVED because the class stamps a bare number instead of an enum member: ${literalUnresolved.slice(0, 12).join(' ') || '(none)'}`);
	assert.strictEqual(literalUnresolved.filter(t => t.endsWith(':NO_STAMP_AT_ALL')).length, 0,
		`a reply class with no opcode write of any shape reached the walk: ${literalUnresolved.filter(t => t.endsWith(':NO_STAMP_AT_ALL')).join(' ')}`);
	assert.ok(tokens >= 12, `the walk produced only ${tokens} tokens, which means it silently stopped`);
});
check('C07 the walk cannot invent a class: every reply class is constructed somewhere', () => {
	const constructed = new Set();
	for (const rel of csFiles.concat([DISPATCH]) ) {
		for (const m of readCached(rel).matchAll(/new\s+([A-Za-z0-9_]+)\s*\(/g)) constructed.add(m[1]);
	}
	for (const r of rows) {
		if (r.reply_packets === 'none') continue;
		for (const token of r.reply_packets.split(' ')) {
			const cls = token.split(/[=:]/)[0];
			assert.ok(constructed.has(cls), `${cls} (row ${r.raw_wire}) is never constructed in AgentServer`);
		}
	}
});
check('C08 reason codes are emitted by rules, never typed per row', () => {
	const emitted = new Set([...replaySrc.matchAll(/reasons\.push\('([A-Z0-9_]+)'\)/g)].map(m => m[1]));
	emitted.add('CLEAN');
	const used = new Set();
	for (const r of rows) for (const code of r.reason_codes.split('|')) used.add(code);
	for (const code of used) assert.ok(emitted.has(code), `"${code}" appears in the artifact but no rule pushes it`);
	// The vocabulary is a wrapped sentence in the header: collect the comment lines from the clause that
	// opens it to the one that closes it, so a code added to the prose without a rule is caught.
	const vocabStart = commentLines.findIndex(l => l.includes('reason_codes vocabulary is'));
	assert.ok(vocabStart >= 0, 'the header no longer documents the reason-code vocabulary');
	const vocabLines = [];
	for (let i = vocabStart; i < commentLines.length && !commentLines[i].includes('Every one is emitted'); i++) vocabLines.push(commentLines[i]);
	const promised = [...new Set(vocabLines.join(' ').match(/\b[A-Z0-9_]{4,}\b/g) || [])];
	assert.ok(promised.length >= 12, `only ${promised.length} codes were read out of the header`);
	for (const code of promised) assert.ok(emitted.has(code), `"${code}" is promised by the header but no rule can emit it`);
});
check('C09 the candidate-vs-manifest reason codes agree with the manifest join', () => {
	for (const r of rows.filter(x => x.candidate_rx !== 'NONE')) {
		const [, logicalText] = r.candidate_rx.split('->');
		const logical = Number(logicalText);
		const e = manifestAtRaw.get(Number(r.raw_wire)) || [];
		const codes = new Set(r.reason_codes.split('|'));
		if (e.length === 0) assert.ok(codes.has('CANDIDATE_NOT_MANIFEST_DERIVABLE') && codes.has('WIRE_NOT_IN_MANIFEST'),
			`row ${r.raw_wire}: absent from the manifest but not flagged`);
		else if (e.some(x => x.logical === logical)) assert.ok(codes.has('CANDIDATE_CONFIRMED_BY_MANIFEST'),
			`row ${r.raw_wire}: the manifest carries this pair but it is not flagged as confirmed`);
		else assert.ok(codes.has('CANDIDATE_LOGICAL_CONTRADICTS_MANIFEST'),
			`row ${r.raw_wire}: the manifest contradicts the claim and nothing says so`);
	}
	const unresolved = commentLines.filter(l => l.includes('Unresolved candidate claim')).join(' ');
	assert.ok(unresolved.includes('858->653'), `the header must name the claim the manifest cannot produce, found: ${unresolved}`);
});

// =========================================================== D — the shipped state

console.log('--- D: the tree the register describes is the tree the owner authorized, and the tool cannot change that');
// Increment 22 wrote this section while the build was dormant, so emptiness was the proof. The same
// guard now has to be read against the owner's decision, and that decision lives in exactly one file:
// comparing the tree with numbers typed in here would be a tautology, so the expected state is imported.
const authorization = require('../approved_activation_set.js');
const shippedState = authorization.readStateIn(ROOT);
check('D01 the shipped approval lists are the authorized sets and the header restates them', () => {
	assert.ok(authorization.sameSet(shippedState.rxPairs, authorization.APPROVED_RX),
		`ApprovedRxEntries is ${shippedState.rxPairs.map(p => `${p.key}->${p.value}`).join(' ')}, not the authorized set`);
	assert.ok(authorization.sameSet(shippedState.txPairs, authorization.APPROVED_TX),
		`ApprovedTxEntries is ${shippedState.txPairs.map(p => `${p.key}->${p.value}`).join(' ')}, not the authorized set`);
	const stateLine = commentLines.filter(l => /Approved(Rx|Tx)Entries=/.test(l)).join(' ');
	assert.ok(stateLine.includes(`ApprovedRxEntries=${authorization.APPROVED_RX.length} pair(s)`),
		`the header must state the RX count it measured, found: ${stateLine}`);
	assert.ok(stateLine.includes(`ApprovedTxEntries=${authorization.APPROVED_TX.length} pair(s)`),
		'the header must state the TX count it measured');
	// A bare count can be dressed up; the line has to name the pairs it counted.
	for (const p of authorization.APPROVED_RX) {
		assert.ok(stateLine.includes(`${p.key}->${p.value}`), `the header omits the approved pair ${p.key}->${p.value}`);
	}
});
check('D02 both gates are the authorized way round, the permission set is the authorized one and the profile is R187237', () => {
	const conf = read('AgentServer/AgentServer/Conf.cs');
	assert.ok(conf.includes(`public static bool EnableRxTranslation = ${authorization.GATES.rx};`),
		`Conf.EnableRxTranslation is not the authorized ${authorization.GATES.rx}`);
	assert.ok(conf.includes(`public static bool EnableTxTranslation = ${authorization.GATES.tx};`),
		`Conf.EnableTxTranslation is not the authorized ${authorization.GATES.tx}`);
	const register = read(REGISTER);
	const permitted = authorization.parsePermitted(register);
	assert.ok(permitted.present, 'the register no longer derives activationPermission from IsOwnerApproved');
	const want = authorization.PERMITTED_DESCRIPTORS.map(d => `${d.direction}:${d.raw}:${d.logical}`).sort();
	const got = [...permitted.rx.map(p => `Rx:${p.raw}:${p.logical}`), ...permitted.tx.map(p => `Tx:${p.raw}:${p.logical}`)].sort();
	assert.deepStrictEqual(got, want, `the descriptors holding activation permission are ${got.join(' ')}, not the authorized set`);
	// The gate the register is judged on has to be the gate the header says it is, or today_rx_basis
	// describes a build that is not the one this artifact was generated from.
	const gateLine = commentLines.filter(l => /EnableRxTranslation=/.test(l)).join(' ');
	assert.ok(gateLine.includes(`EnableRxTranslation=${String(authorization.GATES.rx).toLowerCase()}`),
		`the header does not restate the RX gate it read, found: ${gateLine}`);
	assert.ok(/ClientProfileId = "R187237"/.test(conf), 'the shipped profile is no longer R187237');
});
check('D03 the tool writes only the path it is handed', () => {
	const writes = [...replaySrc.matchAll(/fs\.(writeFileSync|appendFileSync|copyFileSync)\(([^,)]+)/g)];
	assert.strictEqual(writes.length, 1, `the tool performs ${writes.length} filesystem writes, expected 1`);
	assert.strictEqual(writes[0][2].trim(), 'OUT', `the single write must target the path argument, found "${writes[0][2]}"`);
	assert.ok(replaySrc.includes('fs.mkdirSync(path.dirname(OUT)'), 'the output directory is not created from OUT');
	assert.ok(!/writeFileSync\([^)]*R187237OpcodeTable/.test(replaySrc), 'the tool writes the shipped table');
});
check('D04 the shipped manifest did not move while this suite ran', () => {
	assert.strictEqual(sha(TABLE), tableHashBefore, 'R187237OpcodeTable.cs changed during the run');
});

// =========================================================== E — reproducibility + the three repairs

console.log('--- E: reproducible, un-hand-edited, and the three instrument repairs hold');
check('E01 two runs are byte-identical', () => {
	assert.strictEqual(fs.readFileSync(path.join(tmp, 'r1.tsv'), 'utf8'),
		fs.readFileSync(path.join(tmp, 'r2.tsv'), 'utf8'));
});
check('E02 the committed artifact equals a fresh run byte for byte', () => {
	const committed = fs.readFileSync(COMMITTED, 'utf8').replace(/\r\n/g, '\n');
	// Strict, with no allowance for a "state stamp that is allowed to drift". An earlier draft of this
	// check excused exactly the header lines that carry the shipped approval state, to keep the file the
	// owner read at Increment 22. That was the wrong instrument to protect: this TSV is a register
	// re-derived from the shipped tree and the committed capture on every run - which is what section A
	// of this suite exists to prove - and the runner that invokes this suite already refuses a stale
	// artifact. The record the owner read is the Increment 22 report, not this file, and the previous
	// render survives in Git history. Increment 24 regenerated it on the same reasoning.
	assert.strictEqual(committed, text,
		'reports/.../Task13_Increment22_LobbyBurstReplay.tsv is stale — regenerate it');
});
check('E03 case groups share their body, so LOG_OUT_REQ keeps its PackedLogout reply', () => {
	const logout = rows.find(r => Number(r.raw_wire) === 780);
	assert.ok(logout, 'row 780 is gone');
	assert.strictEqual(logout.after_rx_handler, 'ClientConnection.PackedLogout',
		'the fall-through group under case eServer_LOG_OUT_REQ was attributed to the wrong label again');
	assert.ok(logout.reply_packets.includes('PackedDisconnectFromServerAck=eServer_DISCONNECT_FROM_SERVER_ACK/1746'),
		`the logout reply is no longer proven: ${logout.reply_packets}`);
	assert.ok(!logout.reason_codes.includes('REPLY_NOT_PROVEN_BY_WALK'),
		'a provable reply is reported as unproven again');
});
check('E04 a packed-ack shim is never credited with a neighbouring class\'s opcode', () => {
	const joined = rows.map(r => r.reply_packets).join(' ');
	assert.ok(!joined.includes('PackedEmptyAck=eServer_ENTRY_SYSTEM_SHOP_SCHEDULE_NOTIFY'),
		'the misattributed PackedEmptyAck claim is back: PackedEmptyAck has no WriteOP at all');
	const set = rows.find(r => Number(r.raw_wire) === 1004);
	assert.ok(set.reply_packets.includes('PackedEmptyAck=PACKED(1816)/TX-BYPASS'),
		`row 1004 must show the shim's own caller-supplied wire: ${set.reply_packets}`);
	assert.ok(set.reason_codes.includes('REPLY_WIRE_BYPASSES_TX'),
		'a reply that bypasses the TX table has to be flagged as one');
});
check('E05 the carry-over claim about 858->653 is the measured one, not the first draft\'s', () => {
	const prose = commentLines.join(' ');
	assert.ok(prose.includes('IS activatable at runtime'), 'the header no longer states what the dry-run measured');
	assert.ok(prose.includes('the table generator carries'), 'the header no longer states that S1 carries the pair');
	assert.ok(!prose.includes('but is then rejected by the table'),
		'the disproved claim (a cross-name pair would be refused at regeneration) is back');
});
check('E06 the header keeps the caveats that stop this artifact being read as client evidence', () => {
	const prose = commentLines.join(' ');
	for (const claim of ['capture ROWS, not packets', 'This artifact is text-and-capture derived',
		'a real handler executed for a packet the client did not ask for']) {
		assert.ok(prose.includes(claim), `the header no longer carries "${claim}"`);
	}
	assert.strictEqual(commentLines.length, 43, `the header has ${commentLines.length} comment lines`);
	measure(`E06 console of the run under test: ${run2.split('\n').slice(1).join(' / ').trim()}`);
});

fs.rmSync(tmp, { recursive: true, force: true });
for (const [status, name] of checks) console.log(`${status}  ${name}`);
console.log(`\n${checks.length - FAILED}/${checks.length} lobby-burst replay checks passed`
	+ (process.env.I22_REPLAY ? ` (generator: ${process.env.I22_REPLAY})` : ' (generator: shipped)'));
if (FAILED) process.exitCode = 1;
