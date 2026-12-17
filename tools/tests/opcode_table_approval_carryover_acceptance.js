// Task 13 Increment 21 — approval-list carry-over acceptance for tools/gen_r187237_opcode_table.js.
//
// Why this suite exists. ApprovedRxEntries / ApprovedTxEntries are the only runtime home for the
// operator's activation decision (OpcodeRxResolver.FromManifest and OpcodeTxResolver.FromManifest
// read nothing else), and they live inside a GENERATED file. Before Increment 21 the generator
// hard-emitted both lists empty, and because fs.writeFileSync truncates the target, the very command
// the file's own header tells a reader to run discarded every approved pair silently and printed a
// success line. That made the Login -> Lobby unblock undocumentable: an approved 858->653 /
// 1800->1203 / 815->377 set would exist only until the next regenerate.
//
// What is asserted here, in order of the failure it closes:
//   A  a regenerate of the pristine shipped table is byte-identical and deterministic, so the
//      carry-over reader did not disturb the evidence manifest (737 rows / 104 identity);
//   B  a seeded activation — the critical-path RX set plus the two reply TX pairs — survives a
//      regenerate VERBATIM, in its own formatting, with the exact counts on stdout and the NOTE
//      kinds (identity pair, cross-name pair) reported in the right direction;
//   C  a list this tool cannot fully parse, or that would stop the server at boot, is REFUSED before
//      the target is opened for writing, and each refused target's bytes are proven unchanged;
//   D  an absent target still produces the file, but loudly: two WARNING lines and empty lists,
//      reproducing the checked-in evidence state exactly;
//   E  dormancy guards on the shipped tree, plus a pin that the generator no longer hard-emits an
//      empty initializer (if that regresses, section B goes red and this check says why).
//
// Increment 24 re-point (NOT a loosening). The owner authorized a limited activation, so "the shipped
// lists are empty and both gates are false" stopped being a fact about the tree and became a fact about
// one of its possible states. Sections A, B, D and E now ask tools/approved_activation_set.js which
// state this tree is in and assert the generator carries THAT, verbatim: a dormant tree must round-trip
// empty lists, an armed tree must round-trip exactly the approved six pairs, and a tree armed with any
// other set is a failure this suite reports rather than a state it silently tolerates. The seed fixtures
// are unchanged in kind — they always replaced whole declarations, which is why they never depended on
// the shipped lists being empty; only the assertions about the SHIPPED file did.
//
// Every target is a file under os.tmpdir(). The shipped table is only ever READ; it is never passed
// as the output argument, and its bytes are compared before and after the whole run. Nothing here
// opens a translation gate, grants an activation permission, adds an approval entry to the shipped
// table, starts a client or a server, or writes anything into the repository.
//
// Mutation-control hook: I21_GENERATOR=<path> points the suite at a modified copy of the generator.
// tools/run_increment21_mutation_controls.sh builds such copies inside a tmp skeleton whose csv/ and
// Opcodes.cs are byte-copies of the real inputs, so a mutated generator sees the same manifest. With
// the variable unset the suite exercises the shipped tools/gen_r187237_opcode_table.js.
//
// Usage: node tools/tests/opcode_table_approval_carryover_acceptance.js
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const GEN = process.env.I21_GENERATOR
	? path.resolve(process.env.I21_GENERATOR)
	: path.join(ROOT, 'tools', 'gen_r187237_opcode_table.js');
const SHIPPED = path.join(ROOT, 'AgentServer', 'AgentServer.Structuring.Opcode', 'R187237OpcodeTable.cs');
// The single authorization registry the whole campaign reads: which pairs are approved, which are
// excluded by name, and what state the shipped tree is allowed to be in.
const approval = require(path.join(ROOT, 'tools', 'approved_activation_set.js'));

const LIST_TYPE = 'IReadOnlyList<KeyValuePair<ushort, ushort>>';
const EMPTY_INITIALIZER = 'new List<KeyValuePair<ushort, ushort>>().AsReadOnly()';
const declPrefix = name => `public static readonly ${LIST_TYPE} ${name} = `;
const LITERAL = /new KeyValuePair<ushort, ushort>\(\s*(\d+)\s*,\s*(\d+)\s*\)/g;
// The declaration locator, by span rather than by remembered text: before the activation the shipped
// declarations were the empty ones and could be matched literally; now that the same file may hold the
// approved pairs, only "from this marker to its own semicolon" identifies a declaration in both states.
function declRange(source, name) {
	const marker = declPrefix(name);
	const at = source.indexOf(marker);
	assert.ok(at >= 0, `build: no "${marker}" declaration in the shipped table`);
	const end = source.indexOf(';', at + marker.length);
	assert.ok(end > at, `build: ${name} has no terminating semicolon in the shipped table`);
	return { at, end: end + 1 };
}
function declText(source, name) {
	const { at, end } = declRange(source, name);
	return source.slice(at, end);
}

// The critical path the captured client is actually waiting on, taken from LoginPathRegister's cited
// rows: RX is raw -> logical, TX is logical -> raw. These numbers are seeded into TEMPORARY files
// only; none of them is added to the shipped table by this suite.
const CRITICAL_RX = [[858, 653], [1800, 1203], [1004, 429], [1761, 1129], [217, 716], [780, 1764]];
const REPLY_TX = [[815, 377], [1555, 71]];
// Identity pairs are legal in both lists: the resolver records them and never translates them, so
// they must survive verbatim and must not be reported as an ambiguity or a chain.
const IDENTITY = [2, 2];

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'opcode-table-carryover-'));
const p = n => path.join(tmp, n);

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

// ------------------------------------------------------------- fixture builders

function listBody(pairs) {
	if (!pairs.length) return 'new List<KeyValuePair<ushort, ushort>>()';
	return 'new List<KeyValuePair<ushort, ushort>>\n\t\t{\n'
		+ pairs.map(q => `\t\t\tnew KeyValuePair<ushort, ushort>(${q[0]}, ${q[1]}),`).join('\n')
		+ '\n\t\t}';
}

// Replaces one whole declaration of `source`, found by its marker and its own semicolon. A fixture
// whose marker is missing is a broken fixture, so declRange asserts rather than returning a no-op.
function repl(source, name, text) {
	const { at, end } = declRange(source, name);
	return source.slice(0, at) + text + source.slice(end);
}
function seed(source, name, pairs) {
	return repl(source, name, declPrefix(name) + listBody(pairs) + '.AsReadOnly();');
}
function seededRx(pairs) {
	return seed(pristine, 'ApprovedRxEntries', pairs);
}
function seededBoth(pairs, txPairs) {
	return seed(seed(pristine, 'ApprovedRxEntries', pairs), 'ApprovedTxEntries', txPairs);
}

const shippedBefore = fs.readFileSync(SHIPPED);
const pristine = shippedBefore.toString('utf8');
// The state this tree is in, read from the shipped sources rather than assumed. Every assertion below
// that used to say "empty lists / false gates" is now a statement about THIS state and the
// authorization's description of it.
const state = approval.readStateIn(ROOT);
const verdict = approval.classify(state);
const ARMED = verdict.verdict === 'ARMED_APPROVED';
const CARRIED = `approval lists carried: rx=${state.rxPairs.length} tx=${state.txPairs.length}`;
assert.ok(declText(pristine, 'ApprovedRxEntries').includes(state.rxInitializer)
	&& declText(pristine, 'ApprovedTxEntries').includes(state.txInitializer),
	'the shipped table does not hold the approval declarations this suite reads; update this suite');

// ------------------------------------------------------------- generator driver

function runGen(target) {
	let stdout = '';
	let stderr = '';
	let code = 0;
	try {
		stdout = execFileSync(process.execPath, [GEN, target], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
	} catch (err) {
		code = typeof err.status === 'number' ? err.status : -1;
		stdout = err.stdout || '';
		stderr = err.stderr || '';
	}
	return {
		code,
		stdout,
		stderr,
		out: fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null,
		refused: /CarryOverError/.test(stderr),
	};
}

function pairsOf(source, name) {
	const at = source.indexOf(declPrefix(name));
	assert.ok(at >= 0, 'no ' + name + ' declaration in the generated output');
	const end = source.indexOf('.AsReadOnly();', at);
	assert.ok(end > at, name + ': no terminating .AsReadOnly(); in the generated output');
	return [...source.slice(at, end).matchAll(LITERAL)].map(m => [parseInt(m[1]), parseInt(m[2])]);
}

// a seeded fixture with deliberately damaged text is built by writing the declaration outright
function damaged(name, text) {
	return repl(pristine, name, text);
}

// ================================================================= A — pristine

console.log('--- A: a pristine regenerate must not disturb the evidence manifest');
const a1 = p('a1_first.cs');
const a2 = p('a2_second.cs');
fs.writeFileSync(a1, pristine);
fs.writeFileSync(a2, pristine);
const ra = runGen(a1);
const ra2 = runGen(a2);

check('A01 a regenerate carrying the shipped lists exits 0 and reports exactly what it carried', () => {
	assert.strictEqual(ra.code, 0, 'stdout:\n' + ra.stdout + 'stderr:\n' + ra.stderr);
	assert.ok(ra.stdout.includes(CARRIED), `expected "${CARRIED}" in:\n` + ra.stdout);
});
check('A02 the regenerate is byte-identical to the shipped table', () => {
	assert.ok(Buffer.compare(fs.readFileSync(a1), shippedBefore) === 0,
		'a pristine regenerate differs from the checked-in table, so the carry-over reader changed the emitted bytes');
});
check('A03 the generator is deterministic across two runs', () => {
	assert.ok(Buffer.compare(fs.readFileSync(a1), fs.readFileSync(a2)) === 0);
});
check('A04 the manifest arithmetic the citation suites pin is still 737 rows / 104 identity / 633 reshuffled', () => {
	assert.ok(/Wrote R187237OpcodeTable\.cs: 737 entries; 104 identity, 633 reshuffled/.test(ra.stdout), ra.stdout);
});
check('A05 carrying the shipped lists emits the shipped declarations, in the shipped formatting', () => {
	assert.ok(ra.out.includes(declText(pristine, 'ApprovedRxEntries')), 'the RX declaration is not the one it read');
	assert.ok(ra.out.includes(declText(pristine, 'ApprovedTxEntries')), 'the TX declaration is not the one it read');
});

// ================================================================= B — seeded activation

console.log('--- B: an operator activation must survive the toolchain allowed to rewrite its file');
const seeded = seededBoth(CRITICAL_RX.concat([IDENTITY]), REPLY_TX.concat([IDENTITY]));
const b1 = p('b_seeded_before.cs');
const b2 = p('b_seeded_after.cs');
fs.writeFileSync(b1, seeded);
fs.writeFileSync(b2, seeded);
const rb = runGen(b2);

check('B01 a regenerate of a seeded activation exits 0 and reports what it carried', () => {
	assert.strictEqual(rb.code, 0, 'stderr:\n' + rb.stderr);
	assert.ok(rb.stdout.includes('approval lists carried: rx=7 tx=3'), rb.stdout);
});
check('B02 the seeded activation survives the regenerate VERBATIM, formatting included', () => {
	assert.ok(Buffer.compare(fs.readFileSync(b2), fs.readFileSync(b1)) === 0,
		'the generator rewrote the approval list instead of carrying it over verbatim');
});
check('B03 all 7 seeded RX pairs are present, in order, still raw -> logical', () => {
	assert.deepStrictEqual(pairsOf(rb.out, 'ApprovedRxEntries'), CRITICAL_RX.concat([IDENTITY]));
});
check('B04 all 3 seeded TX pairs are present, in order, still logical -> raw', () => {
	assert.deepStrictEqual(pairsOf(rb.out, 'ApprovedTxEntries'), REPLY_TX.concat([IDENTITY]));
});
check('B05 the cross-name lobby route 858->653 is reported as absent from the name-matched manifest', () => {
	const notes = rb.stdout.split('\n').filter(l => l.startsWith('NOTE') && l.includes('ApprovedRxEntries'));
	assert.ok(notes.some(l => l.includes('(858, 653) is not a row of the name-matched manifest')), rb.stdout);
});
check('B06 a manifest-backed TX reply is NOT falsely reported as unmanifested (direction matters)', () => {
	const txNotes = rb.stdout.split('\n').filter(l => l.startsWith('NOTE') && l.includes('is not a row'));
	assert.ok(!txNotes.some(l => l.includes('ApprovedTxEntries')), 'false NOTEs:\n' + txNotes.join('\n'));
});
check('B07 both identity pairs are reported as recorded-but-never-translated', () => {
	const notes = rb.stdout.split('\n').filter(l => l.startsWith('NOTE'));
	assert.ok(notes.some(l => l.includes('ApprovedRxEntries: (2, 2) is an identity pair')), rb.stdout);
	assert.ok(notes.some(l => l.includes('ApprovedTxEntries: (2, 2) is an identity pair')), rb.stdout);
});
check('B08 exactly three NOTEs are printed, so clean rows stay quiet', () => {
	const n = rb.stdout.split('\n').filter(l => l.startsWith('NOTE')).length;
	assert.strictEqual(n, 3, rb.stdout);
});
measure('B09 NOTE text as printed:\n      ' + rb.stdout.split('\n').filter(l => l.startsWith('NOTE')).join('\n      '));
check('B10 an identity pair whose value is a translated key is not a chain, because the resolver keeps identity out of the map', () => {
	const f = p('b_identity_target.cs');
	fs.writeFileSync(f, seededRx([[858, 653], [653, 653]]));
	const r = runGen(f);
	assert.strictEqual(r.code, 0, 'stderr:\n' + r.stderr);
	assert.deepStrictEqual(pairsOf(r.out, 'ApprovedRxEntries'), [[858, 653], [653, 653]]);
});
check('B11 an exact duplicate pair is accepted, because assigning it twice is idempotent', () => {
	const f = p('b_duplicate_same.cs');
	const text = seededRx([[858, 653], [858, 653]]);
	fs.writeFileSync(f, text);
	const r = runGen(f);
	assert.strictEqual(r.code, 0, 'stderr:\n' + r.stderr);
	assert.ok(Buffer.compare(fs.readFileSync(f), Buffer.from(text)) === 0);
});
check('B12 a TX-only activation still carries the untouched RX list, and vice versa', () => {
	const f = p('b_tx_only.cs');
	fs.writeFileSync(f, seed(pristine, 'ApprovedTxEntries', REPLY_TX));
	const r = runGen(f);
	assert.strictEqual(r.code, 0, 'stderr:\n' + r.stderr);
	assert.ok(r.out.includes(declText(pristine, 'ApprovedRxEntries')), 'the untouched RX list was altered');
	assert.deepStrictEqual(pairsOf(r.out, 'ApprovedTxEntries'), REPLY_TX);
});

// ================================================================= C — fail closed

console.log('--- C: an approval this tool cannot prove safe is refused before the file is opened');
function refusal(label, fixture, phrase, extra) {
	const f = p('c_' + label + '.cs');
	fs.writeFileSync(f, fixture);
	const before = fs.readFileSync(f);
	const r = runGen(f);
	check(`C ${label}: ${extra || ''}`, () => {
		assert.notStrictEqual(r.code, 0, 'the generator ACCEPTED a list it must refuse:\n' + r.stdout);
		assert.ok(r.refused, 'expected a CarryOverError, got stderr:\n' + r.stderr + '\nstdout:\n' + r.stdout);
		assert.ok(r.stderr.includes(phrase), `expected "${phrase}" in stderr:\n` + r.stderr);
		assert.ok(Buffer.compare(fs.readFileSync(f), before) === 0,
			'the refused target was still modified — a refusal that truncates is the Increment 21 defect');
	});
}

refusal('rx-declaration-deleted', repl(pristine, 'ApprovedRxEntries', ''),
	'no "public static readonly IReadOnlyList<KeyValuePair<ushort, ushort>> ApprovedRxEntries = " declaration found',
	'without the declaration there is nothing to read back, and emitting an empty list would discard the decision');
refusal('rx-initializer-null', damaged('ApprovedRxEntries', declPrefix('ApprovedRxEntries') + 'null;'),
	'the initializer is not a "new List<KeyValuePair<ushort, ushort>>',
	'a list this tool cannot read is not a list it may overwrite');
refusal('rx-terminator-missing', repl(pristine, 'ApprovedRxEntries', declPrefix('ApprovedRxEntries') + EMPTY_INITIALIZER),
	'has no terminator of its own',
	'a declaration that runs on into the next one must not be completed by guesswork');
refusal('rx-non-numeric-operand', repl(pristine, 'ApprovedRxEntries',
	declPrefix('ApprovedRxEntries') + 'new List<KeyValuePair<ushort, ushort>>\n\t\t{\n\t\t\tnew KeyValuePair<ushort, ushort>(abc, 653),\n\t\t}.AsReadOnly();'),
	'literals were found but only 0 parsed',
	'an operand this tool cannot parse means the count of approved pairs is unknown');
refusal('rx-ambiguous-key', seededRx([[858, 653], [858, 429]]),
	'is approved twice with different targets',
	'the RX resolver throws Ambiguous mapping on this set, so the server would not boot');
check('C-chain RX output/input overlap is accepted under one-shot resolution', () => {
	const f = p('c_rx_one_shot.cs'); const fixture = seededRx([[858, 653], [653, 425]]);
	fs.writeFileSync(f, fixture); const r = runGen(f);
	assert.strictEqual(r.code, 0, 'stderr:\\n' + r.stderr);
	assert.deepStrictEqual(pairsOf(r.out, 'ApprovedRxEntries'), [[858, 653], [653, 425]]);
});
check('C-chain TX output/input overlap is accepted under one-shot resolution', () => {
	const f = p('c_tx_one_shot.cs'); const fixture = seededBoth(CRITICAL_RX, REPLY_TX.concat([[71, 914]]));
	fs.writeFileSync(f, fixture); const r = runGen(f);
	assert.strictEqual(r.code, 0, 'stderr:\\n' + r.stderr);
	assert.deepStrictEqual(pairsOf(r.out, 'ApprovedTxEntries'), REPLY_TX.concat([[71, 914]]));
});
refusal('out-of-domain', seededRx([[9000, 70000]]),
	'is outside ushort',
	'a 16-bit opcode is the whole domain of this table');
refusal('tx-out-of-domain', seededBoth([], [[70000, 815]]),
	'is outside ushort',
	'the same domain rule holds for TX keys');

check('C10 a refusal leaves the whole repository untouched, not only the refused file', () => {
	assert.ok(Buffer.compare(fs.readFileSync(SHIPPED), shippedBefore) === 0);
});

// ================================================================= D — absent target

console.log('--- D: generating where no table exists must be loud, not silently empty');
const d1 = p('d_absent.cs');
const rd = runGen(d1);
check('D01 an absent target still produces the file and exits 0', () => {
	assert.strictEqual(rd.code, 0, 'stderr:\n' + rd.stderr);
	assert.ok(fs.existsSync(d1));
});
check('D02 two WARNING lines say the approval lists are being emitted empty', () => {
	const warnings = rd.stdout.split('\n').filter(l => l.startsWith('WARNING'));
	assert.strictEqual(warnings.length, 2, rd.stdout);
	assert.ok(warnings[0].includes('the approval lists are being emitted EMPTY'), warnings[0]);
	assert.ok(warnings[1].includes('An activation lives in this file'), warnings[1]);
});
check('D03 a fresh generation moves nothing but the two approval declarations, and is the dormancy baseline', () => {
	// Before the activation this check could say "byte-identical to the shipped table". Armed, the
	// honest claim is narrower and stronger: everything OUTSIDE the two approval lists — the 737-entry
	// manifest above all — is unchanged, and the lists come back empty, which is exactly what the
	// WARNING lines exist to tell an operator who runs the generator where no table was.
	const fresh = fs.readFileSync(d1, 'utf8');
	const strip = s => repl(repl(s, 'ApprovedRxEntries', '<RX>'), 'ApprovedTxEntries', '<TX>');
	assert.strictEqual(strip(fresh), strip(pristine),
		'a fresh generation changed more than the two approval declarations');
	if (ARMED) {
		assert.deepStrictEqual([pairsOf(fresh, 'ApprovedRxEntries'), pairsOf(fresh, 'ApprovedTxEntries')], [[], []],
			'an armed tree regenerated from nothing still emitted approved pairs, so D02 would be a lie');
		measure('D03 armed: the fresh file is the dormant shape, which is what D02 warns about');
	} else {
		assert.ok(Buffer.compare(fs.readFileSync(d1), shippedBefore) === 0,
			'dormant: a fresh generation is not the same as the shipped table');
	}
});
check('D04 stdout records that nothing was carried, so a log line cannot be read as an activation', () => {
	assert.ok(rd.stdout.includes('approval lists carried: rx=0 tx=0 (no existing file)'), rd.stdout);
});

// ================================================================= E — dormancy + pins

console.log('--- E: the shipped tree is in a state the authorization describes, and the defect stays fixed');
const genSrc = fs.readFileSync(GEN, 'utf8');
check('E01 the shipped approval lists are exactly what this tree state says they are', () => {
	// DORMANT (both lists empty) and ARMED_APPROVED (both lists == the authorized set) are the only two
	// states the campaign will call legal. ARMED_OTHER — a widened or narrowed list, an excluded pair, a
	// foreign count — is what this check is for, so it is reported as a finding rather than tolerated.
	assert.ok(['DORMANT', 'ARMED_APPROVED'].includes(verdict.verdict),
		`the shipped tree is ${verdict.verdict}: ${verdict.findings.join(' | ')}`);
	if (ARMED) {
		assert.ok(approval.sameSet(state.rxPairs, approval.APPROVED_RX), 'the armed RX list is not the authorized set');
		assert.ok(approval.sameSet(state.txPairs, approval.APPROVED_TX), 'the armed TX list is not the authorized set');
		assert.ok(declText(pristine, 'ApprovedRxEntries').includes(approval.initializerFor(approval.APPROVED_RX)),
			'the armed RX initializer is not the canonical shape the generator emits');
	} else {
		assert.ok(declText(pristine, 'ApprovedRxEntries').includes(EMPTY_INITIALIZER)
			&& declText(pristine, 'ApprovedTxEntries').includes(EMPTY_INITIALIZER), 'a dormant tree has a non-empty list');
	}
	measure(`E01 shipped approval state: ${verdict.verdict} — ${verdict.summary}`);
});
check('E02 the generator no longer hard-emits an empty approval list (the Increment 21 defect)', () => {
	assert.ok(genSrc.includes('ApprovedRxEntries = ${rx.initializer};'), 'the RX declaration is not templated on the carried value');
	assert.ok(genSrc.includes('ApprovedTxEntries = ${tx.initializer};'), 'the TX declaration is not templated on the carried value');
	assert.ok(!genSrc.includes("ApprovedRxEntries = new List<KeyValuePair<ushort, ushort>>().AsReadOnly();"),
		'the generator hard-emits an empty RX list again, which silently discards any activation');
});
check('E03 every refusal path is taken before fs.writeFileSync opens the target', () => {
	const write = genSrc.lastIndexOf('fs.writeFileSync(target, out)');
	const throws = ['Refusing to regenerate', 'CarryOverError('].map(s => genSrc.indexOf(s));
	assert.ok(write > 0 && throws.every(t => t >= 0 && t < write), 'a refusal message appears after the write');
});
const confSrc = fs.readFileSync(path.join(ROOT, 'AgentServer', 'AgentServer', 'Conf.cs'), 'utf8');
const gate = name => new RegExp(`public static bool ${name} = (true|false);`).exec(confSrc);
check('E04 the translation gates are exactly what this tree state says they are', () => {
	// The pairing that matters is gate-vs-list: an open gate over an empty list means the resolver is
	// translating with no approved mapping, and a closed gate over a populated one means an operator's
	// activation is silently inert. Both are findings, in either direction.
	const rx = gate('EnableRxTranslation'), tx = gate('EnableTxTranslation');
	assert.ok(rx && tx, 'a translation gate declaration was not found in Conf.cs');
	const open = { rx: rx[1] === 'true', tx: tx[1] === 'true' };
	const populated = { rx: state.rxPairs.length > 0, tx: state.txPairs.length > 0 };
	assert.strictEqual(open.rx, populated.rx, `EnableRxTranslation=${open.rx} over ${state.rxPairs.length} approved RX pairs`);
	assert.strictEqual(open.tx, populated.tx, `EnableTxTranslation=${open.tx} over ${state.txPairs.length} approved TX pairs`);
	if (ARMED) {
		assert.strictEqual(open.rx, approval.GATES.rx, 'the RX gate disagrees with the authorization');
		assert.strictEqual(open.tx, approval.GATES.tx, 'the TX gate disagrees with the authorization');
	}
	measure(`E04 gates rx=${open.rx} tx=${open.tx}, lists rx=${state.rxPairs.length} tx=${state.txPairs.length}`);
});
check('E05 the shipped manifest is still 737 rows with 104 identity', () => {
	const rows = pristine.split('\n').filter(l => l.includes('new Entry('));
	const identity = pristine.split('\n').filter(l => /new Entry\("[^"]+", (\d+), \1\)/.test(l));
	assert.strictEqual(rows.length, 737);
	assert.strictEqual(identity.length, 104);
	assert.ok(pristine.includes('new Entry("eServer_FARM_CRAFT_PROTOCOL", 2166, 2166)'), 'R187237 Farm Craft identity row is present');
});

fs.rmSync(tmp, { recursive: true, force: true });
for (const [status, name] of checks) console.log(`${status}  ${name}`);
console.log(`\n${checks.length - FAILED}/${checks.length} approval-list carry-over checks passed`
	+ (process.env.I21_GENERATOR ? ` (generator: ${process.env.I21_GENERATOR})` : ' (generator: shipped)')
	+ ` — tree state ${verdict.verdict}`);
if (FAILED) process.exitCode = 1;
