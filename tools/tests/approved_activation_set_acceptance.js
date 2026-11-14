// Task 13 Increment 24 — acceptance suite for tools/approved_activation_set.js.
//
// WHY THIS SUITE EXISTS. That module is now the single transcription of one owner message, and it is
// read by four instruments (this campaign's dry-run tool, its acceptance suite, the carryover suite and
// the compiled C# probe). Nothing verified the verifier. If it mis-parses a shipped declaration, every
// consumer inherits the same wrong answer at once, and twenty green suites agree with each other rather
// than with the tree. MASTER TASK §6 forbids promoting a verification level: a reader of the
// authorization has to be tested as strictly as the code that consumes it.
//
// WHAT IS ASSERTED, IN ORDER OF THE FAILURE IT CLOSES:
//   A  the transcription — the six approved pairs, both gates, the NOTE pair and all six named
//      exclusions are what sections 1, 3 and 4 of the owner's message say, and the manifest-membership
//      flag the NOTE pair depends on is re-derived here from the shipped 735 rows, not remembered;
//   B  the canonical initializer — one line, the shape tools/gen_r187237_opcode_table.js carries over
//      verbatim, and what this module writes must be what its own reader reads back;
//   C  the readers over the SHIPPED bytes — the two approval lists, the two gates, the register's
//      descriptor rows, and the line rule that stops one list bleeding into its neighbour;
//   D  the state machine over SYNTHETIC states — DORMANT / ARMED_APPROVED / ARMED_OTHER, including the
//      three ways an armed tree can be wrong (a moved gate, a widened list, an excluded pair) and the
//      one gap classify does NOT close (over-granting permission), which is named rather than hidden;
//   E  the CLI and the armed MIRROR it would describe: the exact bytes the Increment 24 activation
//      intends to write are assembled here, classified, and required to read ARMED_APPROVED — so the
//      activation is proven against the authority before it happens, not described after it.
//
// SAFETY. The module under test parses source text and writes nothing; this suite proves that with
// before/after hashes of the three shipped files it reads. Every armed tree is a mirror under
// os.tmpdir(). Nothing here opens a gate, populates a production approval list, grants an activation
// permission, compiles, runs a client or a server, sends a packet, reads a database or touches
// Anti-Cheat.
//
// Usage: node tools/tests/approved_activation_set_acceptance.js
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const MODULE = path.join(ROOT, 'tools', 'approved_activation_set.js');
const approval = require(MODULE);
const CONF = path.join(ROOT, approval.CONF_REL);
const TABLE = path.join(ROOT, approval.TABLE_REL);
const REGISTER = path.join(ROOT, approval.REGISTER_REL);
const ENTRY_LITERAL = /new Entry\(\s*"[^"]*"\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g;

const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const tableSource = fs.readFileSync(TABLE, 'utf8');
const confSource = fs.readFileSync(CONF, 'utf8');
const registerSource = fs.readFileSync(REGISTER, 'utf8');
const hashesBefore = [CONF, TABLE, REGISTER].map(sha);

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
const pair = p => `${p.key}->${p.value}`;
const asPair = p => ({ key: p.key, value: p.value });
const wire = d => `${d.raw}->${d.logical}`;
const spawn = (file, args, opts) => spawnSync(process.execPath, [file, ...args],
	Object.assign({ encoding: 'utf8', maxBuffer: 16 << 20 }, opts || {}));

// ================================================================= A — the transcription

console.log('--- A: what the owner approved, checked against the owner\'s message');
check('A01 APPROVED_RX is the four RX mappings of section 1 plus the one the live session captured, in raw-wire order', () => {
	assert.deepStrictEqual(approval.APPROVED_RX.map(pair), ['217->716', '858->653', '1456->345', '1761->1129', '1800->1203']);
	const names = approval.APPROVED_RX.map(p => p.name).join(' ');
	for (const enumName of ['GET_SERVER_TIME_REQ', 'GAME_OPTION_GET_REQ', 'LIVE_MSG', 'GET_AVATAR_REQ']) {
		assert.ok(names.includes(enumName), `section 1 names ${enumName}; the module does not`);
	}
	// 1456->345 is the expansion the second owner message authorizes ("expanding the currently activated
	// opcode set as necessary to make Character Creation → Lobby work"), and it is the only RX pair added:
	// it is the one C->S request the 2026-11-13 session captured (protocol_dump.tsv:68, mapping_applied=no).
	assert.ok(names.includes('SELECT_START_CHARACTER_REQ'), 'the captured Create Character request is missing');
	assert.strictEqual(approval.APPROVED_RX.length, 5, 'the authorized RX set is the four of section 1 plus one captured pair');
});
check('A02 APPROVED_TX is the two TX mappings of section 1 plus the reply to that request, keyed by logical opcode', () => {
	assert.deepStrictEqual(approval.APPROVED_TX.map(pair), ['815->377', '1071->1544', '1555->71']);
	assert.ok(approval.APPROVED_TX.every(p => p.key !== p.value), 'an identity TX mapping would be a no-op, not an activation');
	const names = approval.APPROVED_TX.map(p => p.name).join(' ');
	assert.ok(names.includes('GAME_OPTION_GET_ACK') && names.includes('GET_AVATAR_ACK'), names);
	assert.ok(names.includes('SELECT_START_CHARACTER_ACK'), 'the request was activated without the reply its handler emits');
});
check('A03 both translation gates are authorized true, and the accepted cost is the one NOTE pair', () => {
	assert.deepStrictEqual(approval.GATES, { rx: true, tx: true });
	assert.strictEqual(approval.NOTE_PAIR_RX.key, 858);
	assert.strictEqual(approval.NOTE_PAIR_RX.value, 653);
});
check('A04 section 4 names all four RX exclusions, including the one that names a dispatch', () => {
	assert.deepStrictEqual(approval.EXCLUDED_RX.map(e => `${e.key}->${e.value}`),
		['1004->429', '780->1764', '111->720', '363->null']);
	const withoutTarget = approval.EXCLUDED_RX.filter(e => e.value === null);
	assert.strictEqual(withoutTarget.length, 1, 'exactly one exclusion names a dispatch rather than a pair');
	assert.strictEqual(withoutTarget[0].key, 363);
});
check('A05 section 4 and the section 1 chain collision are both named on the TX side', () => {
	assert.deepStrictEqual(approval.EXCLUDED_TX.map(e => `${e.key}->${e.value}`), ['71->914', '1746->815']);
	// 71->914 is not "unapproved": it is the reason 1555->71 is a two-hop chain risk. Recording it as an
	// exclusion is what makes validation 2.6 ("no chain collision introduced") a set comparison.
	assert.ok(approval.EXCLUDED_TX.some(e => e.name.includes('chain collision')), 'the collision exclusion is unlabeled');
	assert.ok(approval.EXCLUDED_TX.some(e => e.key === 1746), 'a third TX candidate was never recorded as unapproved');
});
check('A06 PERMITTED_DESCRIPTORS applies the raw/logical convention per direction, as section 3 requires', () => {
	// MASTER TASK §4: raw wire values are not logical enum values. An RX pair is (raw, logical); a TX
	// pair is written by the emitter as (logical, raw). Reading the same two numbers as one convention
	// would grant permission to a mapping that does not exist.
	assert.strictEqual(approval.PERMITTED_DESCRIPTORS.length, 8, 'every approved mapping is permitted and nothing else is');
	for (const d of approval.PERMITTED_DESCRIPTORS) {
		const src = d.direction === 'Rx' ? approval.APPROVED_RX : approval.APPROVED_TX;
		const p = src.find(a => a.name === d.name);
		assert.ok(p, `${d.name} is permitted but is not an approved mapping`);
		if (d.direction === 'Rx') assert.deepStrictEqual([d.raw, d.logical], [p.key, p.value]);
		else assert.deepStrictEqual([d.raw, d.logical], [p.value, p.key]);
	}
	assert.deepStrictEqual(approval.PERMITTED_DESCRIPTORS.map(d => `${d.direction} ${wire(d)}`).sort(),
		['Rx 217->716', 'Rx 858->653', 'Rx 1456->345', 'Rx 1761->1129', 'Rx 1800->1203',
			'Tx 377->815', 'Tx 1544->1071', 'Tx 71->1555'].sort());
});
check('A07 no approved mapping is also an excluded one, in either direction', () => {
	for (const ex of approval.EXCLUDED_RX) {
		if (ex.value === null) continue;
		assert.ok(!approval.APPROVED_RX.some(p => p.key === ex.key && p.value === ex.value), `RX ${pair(ex)} is both`);
	}
	for (const ex of approval.EXCLUDED_TX) {
		assert.ok(!approval.APPROVED_TX.some(p => p.key === ex.key && p.value === ex.value), `TX ${pair(ex)} is both`);
	}
	// The near-miss that makes this worth pinning: 815 is an approved TX LOGICAL and the excluded
	// 1746->815's raw wire. Direction and position both have to be read to tell them apart.
	assert.ok(approval.APPROVED_TX.some(p => p.key === 815) && approval.EXCLUDED_TX.some(e => e.value === 815));
});
check('A08 the NOTE pair is the only approved RX mapping absent from the 735-row manifest, re-derived here', () => {
	// The owner accepted a permanent generator NOTE "narrowly scoped to this exact mapping". Whether that
	// is one mapping or four is not a property of this module's prose — it is a property of the shipped
	// table. If the module's inManifest flags disagreed with the table, the note would silently widen.
	const manifest = new Set([...tableSource.matchAll(ENTRY_LITERAL)].map(m => `${m[1]}->${m[2]}`));
	assert.strictEqual(manifest.size, 735, `${manifest.size} manifest rows parsed, expected 735`);
	const absent = approval.APPROVED_RX.filter(p => !manifest.has(pair(p)));
	assert.deepStrictEqual(absent.map(pair), ['858->653'], `RX pairs absent from the manifest: ${absent.map(pair).join(', ')}`);
	assert.deepStrictEqual(absent.map(pair), [pair(approval.NOTE_PAIR_RX)],
		'NOTE_PAIR_RX does not name the mapping the manifest actually lacks');
	for (const p of approval.APPROVED_RX) {
		assert.strictEqual(p.inManifest, manifest.has(pair(p)), `${pair(p)}'s inManifest flag disagrees with the shipped table`);
	}
	measure(`A08 ${approval.APPROVED_RX.length - absent.length} of ${approval.APPROVED_RX.length} approved RX pairs are manifest rows; the NOTE is scoped to ${pair(approval.NOTE_PAIR_RX)}`);
});

// ================================================================= B — the canonical shape

console.log('--- B: what this module writes is what this module reads');
check('B01 the empty case is the shipped shape, byte for byte', () => {
	assert.strictEqual(approval.initializerFor([]), approval.EMPTY_INITIALIZER);
	assert.strictEqual(approval.initializerFor([]), 'new List<KeyValuePair<ushort, ushort>>().AsReadOnly()');
});
check('B02 an armed initializer is one line, in the order given, with no trailing comma', () => {
	const text = approval.initializerFor(approval.APPROVED_RX);
	assert.ok(!text.includes('\n'), 'the canonical shape is a single line');
	assert.strictEqual(text, 'new List<KeyValuePair<ushort, ushort>> { new KeyValuePair<ushort, ushort>(217, 716), '
		+ 'new KeyValuePair<ushort, ushort>(858, 653), new KeyValuePair<ushort, ushort>(1456, 345), '
		+ 'new KeyValuePair<ushort, ushort>(1761, 1129), new KeyValuePair<ushort, ushort>(1800, 1203) }.AsReadOnly()');
});
check('B03 round trip: parseList reads back exactly what initializerFor wrote, in order', () => {
	for (const list of [approval.APPROVED_RX, approval.APPROVED_TX]) {
		const synthetic = `\t${approval.DECLARATION} ApprovedRxEntries = ${approval.initializerFor(list)};\n`;
		assert.deepStrictEqual(approval.parseList(synthetic, 'ApprovedRxEntries').pairs, list.map(asPair));
	}
});
check('B04 the two declarations cannot bleed into each other across the line rule', () => {
	// parseList stops at the first line that ends in ";". Two lists written on consecutive lines — which
	// is exactly how the shipped file and the generator both lay them out — must not share contents.
	const two = ['x',
		`\t${approval.DECLARATION} ApprovedRxEntries = ${approval.initializerFor(approval.APPROVED_RX)};`,
		`\t${approval.DECLARATION} ApprovedTxEntries = ${approval.initializerFor(approval.APPROVED_TX)};`,
		'y'].join('\n');
	assert.deepStrictEqual(approval.parseList(two, 'ApprovedRxEntries').pairs, approval.APPROVED_RX.map(asPair));
	assert.deepStrictEqual(approval.parseList(two, 'ApprovedTxEntries').pairs, approval.APPROVED_TX.map(asPair));
});
check('B05 a reordered list is a different initializer but the same set, so sameSet is the right comparator', () => {
	const forward = approval.initializerFor(approval.APPROVED_RX);
	const reversed = approval.initializerFor(approval.APPROVED_RX.slice().reverse());
	assert.notStrictEqual(forward, reversed, 'the canonical text is order-insensitive, so it cannot fingerprint a list');
	assert.ok(approval.sameSet(approval.parseList(`a\n${approval.DECLARATION} ApprovedRxEntries = ${reversed};`, 'ApprovedRxEntries').pairs,
		approval.APPROVED_RX), 'sameSet is not order-insensitive, so a re-order would read as a widening');
	assert.ok(!approval.sameSet(approval.APPROVED_RX, approval.APPROVED_RX.slice(1)), 'dropping a member does not change the set');
	assert.ok(!approval.sameSet(approval.APPROVED_RX, approval.APPROVED_RX.concat([approval.APPROVED_RX[0]])),
		'a duplicated member is not detected by set length');
});
check('B06 a malformed or vanished declaration is a throw, not an empty list', () => {
	assert.throws(() => approval.parseList('nothing here', 'ApprovedRxEntries'), /no "/);
	assert.throws(() => approval.parseList(`${approval.DECLARATION} ApprovedRxEntries = new List<KeyValuePair<ushort, ushort>> {`,
		'ApprovedRxEntries'), /never terminated/);
	assert.throws(() => approval.parseList(`${approval.DECLARATION} ApprovedRxEntries = new List<KeyValuePair<ushort, ushort>> { new KeyValuePair<ushort, ushort>(217) }.AsReadOnly();`,
		'ApprovedRxEntries'), /literals in ApprovedRxEntries but only 0 parsed/);
	// An empty initializer is the legitimate zero case, and it must parse as zero rather than throw.
	assert.deepStrictEqual(approval.parseList(`${approval.DECLARATION} ApprovedRxEntries = ${approval.EMPTY_INITIALIZER};`,
		'ApprovedRxEntries').pairs, []);
});

// ================================================================= C — the shipped bytes

console.log('--- C: the readers over the files the server would load');
check('C01 readStateIn reads the live tree without throwing, and its initializer text is on disk', () => {
	const state = approval.readStateIn(ROOT);
	assert.strictEqual(typeof state.rxGate, 'boolean');
	assert.strictEqual(typeof state.txGate, 'boolean');
	assert.ok(tableSource.includes(state.rxInitializer), 'the RX initializer text reported is not a substring of the shipped file');
	assert.ok(tableSource.includes(state.txInitializer), 'the TX initializer text reported is not a substring of the shipped file');
	assert.ok(state.rxInitializer !== state.txInitializer || (state.rxPairs.length === 0 && state.txPairs.length === 0),
		'two different lists report identical initializer text');
	measure(`C01 live tree: rx=${state.rxPairs.map(pair).join(' ') || '(empty)'} tx=${state.txPairs.map(pair).join(' ') || '(empty)'} gates=${state.rxGate}/${state.txGate} permitted.present=${state.permitted.present}`);
});
check('C02 every pair read out of the shipped file is in-domain and not an excluded mapping', () => {
	const state = approval.readStateIn(ROOT);
	for (const p of state.rxPairs.concat(state.txPairs)) {
		assert.ok(p.key >= 0 && p.key <= 65535 && p.value >= 0 && p.value <= 65535, `${pair(p)} is outside ushort`);
		assert.ok(Number.isInteger(p.key) && Number.isInteger(p.value), `${pair(p)} is not integral`);
	}
	const excluded = [...approval.EXCLUDED_RX.filter(e => e.value !== null), ...approval.EXCLUDED_TX].map(pair);
	for (const p of state.rxPairs.concat(state.txPairs)) {
		assert.ok(!excluded.includes(pair(p)), `validation 2.7 failed: an excluded mapping ${pair(p)} is live`);
	}
});
check('C03 parseGate reads both shipped gate declarations, and disagrees loudly if one is renamed', () => {
	assert.strictEqual(approval.parseGate(confSource, 'EnableRxTranslation'), confSource.includes('EnableRxTranslation = true'));
	assert.strictEqual(approval.parseGate(confSource, 'EnableTxTranslation'), confSource.includes('EnableTxTranslation = true'));
	assert.throws(() => approval.parseGate(confSource, 'EnableRxTranslationTypo'), /no "public static bool/);
	assert.throws(() => approval.parseGate('int x = 1;', 'EnableRxTranslation'), /no "public static bool/);
});
check('C04 the register already carries a descriptor row for every mapping the authorization names', () => {
	// This is validation 2.2 ("build the exact candidate set"): an approved pair with no register row is
	// an authorization that refers to a mapping this campaign never registered.
	const audit = approval.candidateSetAudit(registerSource);
	// descriptorRows has to see EVERY row, or "no approved pair is missing" would be proven against a
	// partial register. Counted here independently of the module, from the file's own line shapes.
	const counted = registerSource.split('\n').filter(l => /^\t+(Rx|Tx)\(\d+,\s*\d+,\s*"/.test(l)).length;
	assert.strictEqual(audit.rows.length, counted, `the module parsed ${audit.rows.length} rows; the file has ${counted}`);
	assert.ok(counted >= 28, `only ${counted} descriptor rows: the login-path register is not the size it was when this suite was written`);
	assert.deepStrictEqual(audit.findings, [], `the authorization is not backed by the register: ${audit.findings.join('; ')}`);
	for (const p of approval.APPROVED_RX) {
		assert.ok(audit.rows.some(r => r.direction === 'Rx' && r.raw === p.key && r.logical === p.value), `no Rx row for ${pair(p)}`);
	}
	// The TX rows are written (raw, logical), so the authorized 815->377 must be found as 377 raw.
	for (const p of approval.APPROVED_TX) {
		assert.ok(audit.rows.some(r => r.direction === 'Tx' && r.raw === p.value && r.logical === p.key), `no Tx row for ${pair(p)} (register order is ${p.value},${p.key})`);
	}
	measure(`C04 ${audit.rows.length} register rows; all ${approval.PERMITTED_DESCRIPTORS.length} permitted descriptors and all six approved pairs resolve to one`);
});
check('C05 parsePermitted is explicit when the grant does not exist yet, and exact when it does', () => {
	const live = approval.parsePermitted(registerSource);
	assert.strictEqual(live.present, registerSource.includes('private static bool IsOwnerApproved('),
		'present disagrees with the shipped register text');
	if (!live.present) {
		assert.deepStrictEqual([live.rx, live.tx, live.text], [[], [], '']);
		measure('C05 live register has no IsOwnerApproved predicate yet (the grant is pending activation)');
	} else {
		assert.deepStrictEqual(live.rx.map(t => `${t.raw}->${t.logical}`).sort(),
			approval.PERMITTED_DESCRIPTORS.filter(d => d.direction === 'Rx').map(wire).sort());
		assert.deepStrictEqual(live.tx.map(t => `${t.raw}->${t.logical}`).sort(),
			approval.PERMITTED_DESCRIPTORS.filter(d => d.direction === 'Tx').map(wire).sort());
		measure(`C05 live register grants ${live.rx.length} Rx + ${live.tx.length} Tx permissions`);
	}
});
check('C06 a predicate that cannot be split by direction is a throw, not a silently empty permission set', () => {
	const noRx = 'private static bool IsOwnerApproved(ProtocolDirection d, ushort raw, ushort logical) { return raw == 217 && logical == 716; }';
	assert.throws(() => approval.parsePermitted(noRx), /ProtocolDirection.Rx branch/);
	const unclosed = 'private static bool IsOwnerApproved(ProtocolDirection d, ushort raw, ushort logical) { if (d == ProtocolDirection.Rx) { return raw == 217 && logical == 716; }';
	assert.throws(() => approval.parsePermitted(unclosed), /never closed/);
	// A predicate that grants through the right shape is read exactly; a TX tuple after the RX block must
	// not be counted as RX permission.
	const both = 'class X { private static bool IsOwnerApproved(ProtocolDirection direction, ushort raw, ushort logical) {'
		+ ' if (direction == ProtocolDirection.Rx) { return (raw == 217 && logical == 716) || (raw == 858 && logical == 653); }'
		+ ' return (raw == 377 && logical == 815) || (raw == 71 && logical == 1555); } }';
	const read = approval.parsePermitted(both);
	assert.deepStrictEqual([read.present, read.rx.length, read.tx.length], [true, 2, 2]);
	assert.deepStrictEqual(read.tx, [{ raw: 377, logical: 815 }, { raw: 71, logical: 1555 }]);
});

// ================================================================= D — the state machine

console.log('--- D: the three verdicts, over states that do not exist in the tree yet');
const state = (over = {}) => Object.assign({
	rxGate: false, txGate: false, rxInitializer: approval.EMPTY_INITIALIZER, txInitializer: approval.EMPTY_INITIALIZER,
	rxPairs: [], txPairs: [], permitted: { present: false, rx: [], tx: [], text: '' },
}, over);
const armed = {
	rxGate: true, txGate: true,
	rxInitializer: approval.initializerFor(approval.APPROVED_RX),
	txInitializer: approval.initializerFor(approval.APPROVED_TX),
	rxPairs: approval.APPROVED_RX, txPairs: approval.APPROVED_TX,
	permitted: {
		present: true,
		rx: approval.APPROVED_RX.map(p => ({ raw: p.key, logical: p.value })),
		tx: approval.APPROVED_TX.map(p => ({ raw: p.value, logical: p.key })),
		text: 'IsOwnerApproved',
	},
};
check('D01 the dormant state is DORMANT, and its findings are the pre-activation diff rather than a refusal', () => {
	const v = approval.classify(state());
	assert.strictEqual(v.verdict, 'DORMANT');
	assert.strictEqual(v.findings.length, 4, `dormant findings: ${v.findings.join('; ')}`);
	assert.ok(v.summary.includes('both gates false'), v.summary);
});
check('D02 the fully armed state is ARMED_APPROVED with zero findings', () => {
	const v = approval.classify(state(armed));
	assert.strictEqual(v.verdict, 'ARMED_APPROVED', `findings: ${v.findings.join('; ')}`);
	assert.deepStrictEqual(v.findings, []);
	assert.ok(v.summary.includes('permitted=8'), v.summary);
});
check('D03 one gate left closed is ARMED_OTHER, and the finding names that gate', () => {
	for (const key of ['rxGate', 'txGate']) {
		const v = approval.classify(state(Object.assign({}, armed, { [key]: false })));
		assert.strictEqual(v.verdict, 'ARMED_OTHER', `${key}=false read as ${v.verdict}`);
		assert.strictEqual(v.findings.length, 1, `${key}: ${v.findings.join('; ')}`);
		assert.ok(v.findings[0].includes(key === 'rxGate' ? 'EnableRxTranslation' : 'EnableTxTranslation'), v.findings[0]);
	}
});
check('D04 a widened or narrowed approval list is ARMED_OTHER in either direction', () => {
	const widened = state(Object.assign({}, armed, {
		rxPairs: approval.APPROVED_RX.concat([{ key: 999, value: 998 }]),
		rxInitializer: approval.initializerFor(approval.APPROVED_RX.concat([{ key: 999, value: 998 }])),
	}));
	const narrowed = state(Object.assign({}, armed, { rxPairs: approval.APPROVED_RX.slice(1) }));
	for (const [label, s] of [['widened', widened], ['narrowed', narrowed]]) {
		const v = approval.classify(s);
		assert.strictEqual(v.verdict, 'ARMED_OTHER', `${label} list read as ${v.verdict}`);
		assert.ok(v.findings.some(f => f.includes('ApprovedRxEntries')), `${label}: ${v.findings.join('; ')}`);
	}
});
check('D05 an excluded mapping that is live is named as an exclusion, not merely as a list difference', () => {
	// Validation 2.7 has to say WHICH rule broke; "the list differs" would not tell an operator that a
	// pair the owner refused by name is now in production.
	const withExcludedRx = state(Object.assign({}, armed, { rxPairs: [approval.APPROVED_RX[0], { key: 1004, value: 429 }] }));
	const v1 = approval.classify(withExcludedRx);
	assert.strictEqual(v1.verdict, 'ARMED_OTHER');
	assert.ok(v1.findings.some(f => /excluded RX 1004->429/.test(f)), v1.findings.join('; '));
	const withExcludedTx = state(Object.assign({}, armed, { txPairs: approval.APPROVED_TX.concat([{ key: 71, value: 914 }]) }));
	const v2 = approval.classify(withExcludedTx);
	assert.ok(v2.findings.some(f => /excluded TX 71->914/.test(f)), v2.findings.join('; '));
});
check('D06 a partially armed tree is never DORMANT, however the lists look', () => {
	const cases = {
		'lists armed, gates closed': { rxPairs: approval.APPROVED_RX, txPairs: approval.APPROVED_TX },
		'one gate open': { rxGate: true },
		'one RX pair': { rxPairs: [approval.APPROVED_RX[0]] },
		'permission granted alone': { permitted: armed.permitted },
	};
	for (const [label, over] of Object.entries(cases)) {
		const v = approval.classify(state(over));
		assert.notStrictEqual(v.verdict, 'DORMANT', `${label} read as DORMANT, which would let a half-activation pass as untouched`);
		assert.strictEqual(v.verdict, 'ARMED_OTHER', `${label} read as ${v.verdict}: ${v.findings.join('; ')}`);
	}
});
check('D07 a register that grants permission outside IsOwnerApproved is a finding, not an empty permission set', () => {
	const v = approval.classify(state(Object.assign({}, armed, {
		permitted: { present: false, rx: [], tx: [], text: '' },
	})));
	assert.strictEqual(v.verdict, 'ARMED_OTHER');
	assert.ok(v.findings.some(f => f.includes('some other way than IsOwnerApproved')), v.findings.join('; '));
});
check('D08 classify does NOT detect over-granting — the compiled probe owns that, and the gap is recorded', () => {
	// Honest scope: classify compares gates and lists. A seventh permitted descriptor with the lists
	// otherwise authorized reads ARMED_APPROVED here. ScratchActivationProbe.cs F01 checks exactly that
	// case against the register, and the dry-run mirror controls prove the JS side cannot see it. Naming
	// the gap in a passing check is what stops a future reader treating classify as the whole guard.
	const overPermitted = state(Object.assign({}, armed, {
		permitted: { present: true, rx: armed.permitted.rx.concat([{ raw: 1004, logical: 429 }]), tx: armed.permitted.tx, text: '' },
	}));
	const v = approval.classify(overPermitted);
	assert.strictEqual(v.verdict, 'ARMED_APPROVED', 'this check documents a gap; if classify grew the guard, delete it and cite the new check');
	measure('D08 known scope gap: an extra permitted descriptor is invisible to classify (ScratchActivationProbe.cs F01 is the guard)');
});
check('D09 describe() is the one-line header every artifact prints, and it agrees with classify', () => {
	for (const [label, over] of [['dormant', state()], ['armed', state(armed)]]) {
		const s = over;
		const v = approval.classify(s);
		assert.strictEqual(approval.describe(s), `${v.verdict} (${v.summary})`, label);
	}
});

// ================================================================= E — CLI and armed mirror

console.log('--- E: the CLI, over the live tree and over a mirror armed with the activation bytes');
// A mirror is a control only if its bytes actually moved. Before Increment 24 the shipped tree was
// dormant, so copying it and substituting the authorized initializer in was a real change and its
// ARMED_APPROVED verdict could only have come from the copy. After activation the same substitution
// finds its own target already on disk and changes nothing — the "mirror" would be a byte copy of the
// armed tree and its verdict a restatement of the live one. So every mirror is now built in two writes:
// drive the copy to the dormant shape the authorization itself describes, read the verdict, then write
// the scenario's shape and read again. E03 and E04 require the two verdicts to differ, which is what
// proves the module is classifying the mirror rather than the tree it was copied from.
const DORMANT_INITIALIZER = approval.EMPTY_INITIALIZER;
// The predicate shape a tree has when nobody has been granted anything: the same method, the same
// ProtocolDirection.Rx branch parsePermitted requires, and no tuple in either half.
const DORMANT_PREDICATE = [
	'\t\tprivate static bool IsOwnerApproved(ProtocolDirection direction, ushort raw, ushort logical)',
	'\t\t{',
	'\t\t\tif (direction == ProtocolDirection.Rx)',
	'\t\t\t{',
	'\t\t\t\treturn false;',
	'\t\t\t}',
	'\t\t\treturn false;',
	'\t\t}',
].join('\n');
// The predicate the activation writes, built only out of the authorization's own pairs and indented the
// way the shipped register is, so an 'authorized' mirror differs from the tree where the scenario says
// it may and nowhere else.
const AUTHORIZED_PREDICATE = [
	'\t\tprivate static bool IsOwnerApproved(ProtocolDirection direction, ushort raw, ushort logical)',
	'\t\t{',
	'\t\t\tif (direction == ProtocolDirection.Rx)',
	'\t\t\t{',
	`\t\t\t\treturn ${approval.APPROVED_RX.map(p => `(raw == ${p.key} && logical == ${p.value})`).join(' || ')};`,
	'\t\t\t}',
	`\t\t\treturn ${approval.APPROVED_TX.map(p => `(raw == ${p.value} && logical == ${p.key})`).join(' || ')};`,
	'\t\t}',
].join('\n');
function setState(dir, spec) {
	const table = path.join(dir, approval.TABLE_REL.split('/').join(path.sep));
	const conf = path.join(dir, approval.CONF_REL.split('/').join(path.sep));
	const register = path.join(dir, approval.REGISTER_REL.split('/').join(path.sep));
	// each anchor is read out of the mirror at that moment, through the same parser the authority uses,
	// so the writer describes the mirror rather than a remembered copy of the shipped file
	const rewrite = (file, from, to, label) => {
		const src = fs.readFileSync(file, 'utf8');
		assert.ok(src.includes(from), `${label}: ${path.basename(file)} does not contain ${from.slice(0, 60)}`);
		const out = src.split(from).join(to);
		assert.notStrictEqual(out, src, `${label}: substituting ${from.slice(0, 60)} changed nothing`);
		fs.writeFileSync(file, out);
	};
	for (const [name, pairs] of [['ApprovedRxEntries', spec.rx], ['ApprovedTxEntries', spec.tx]]) {
		const here = approval.parseList(fs.readFileSync(table, 'utf8'), name).initializer;
		const want = pairs.length ? approval.initializerFor(pairs) : DORMANT_INITIALIZER;
		if (here !== want) {
			rewrite(table, `${approval.DECLARATION} ${name} = ${here}`,
				`${approval.DECLARATION} ${name} = ${want}`, name);
		}
	}
	for (const [gate, want] of [['EnableRxTranslation', spec.gates[0]], ['EnableTxTranslation', spec.gates[1]]]) {
		const here = approval.parseGate(fs.readFileSync(conf, 'utf8'), gate);
		if (here !== want) {
			rewrite(conf, `public static bool ${gate} = ${here};`, `public static bool ${gate} = ${want};`, gate);
		}
	}
	const src = fs.readFileSync(register, 'utf8');
	const at = src.indexOf('\t\tprivate static bool IsOwnerApproved(');
	if (at < 0) {
		const anchor = '\t\tprivate static ProtocolMappingDescriptor Tx(';
		assert.ok(src.includes(anchor), 'the register has neither IsOwnerApproved nor the Tx factory to insert it above');
		rewrite(register, anchor, `${spec.predicate}\n\n${anchor}`, 'IsOwnerApproved insert');
	} else {
		let depth = 0, end = -1;
		for (let i = src.indexOf('{', at); i < src.length; i++) {
			if (src[i] === '{') depth++;
			else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
		}
		assert.ok(end > 0, "the mirror's IsOwnerApproved is never closed");
		const lineStart = src.lastIndexOf('\n', at) + 1;
		const current = src.slice(lineStart, end);
		if (current !== spec.predicate) {
			rewrite(register, current, spec.predicate, 'IsOwnerApproved body');
		}
	}
	return approval.classify(approval.readStateIn(dir));
}
const DORMANT_SPEC = { rx: [], tx: [], gates: [false, false], predicate: DORMANT_PREDICATE };
// 'authorized' arms the mirror with exactly what section 3 authorizes. 'foreign' arms it with that same
// set plus one pair section 4 excluded by name — gates on, predicate present — so ARMED_OTHER can only
// have come from the extra pair. The first version of that control left both gates false and carried no
// predicate, which made it a weak witness: any of three differences could have produced the refusal.
function makeMirror(kind) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'i24-authority-'));
	for (const rel of [approval.CONF_REL, approval.TABLE_REL, approval.REGISTER_REL]) {
		const target = path.join(dir, rel.split('/').join(path.sep));
		fs.mkdirSync(path.dirname(target), { recursive: true });
		fs.copyFileSync(path.join(ROOT, rel), target);
	}
	fs.mkdirSync(path.join(dir, 'tools'), { recursive: true });
	fs.copyFileSync(MODULE, path.join(dir, 'tools', 'approved_activation_set.js'));
	const base = setState(dir, DORMANT_SPEC);
	const armed = setState(dir, kind === 'authorized'
		? { rx: approval.APPROVED_RX, tx: approval.APPROVED_TX, gates: [true, true], predicate: AUTHORIZED_PREDICATE }
		: { rx: approval.APPROVED_RX.concat([{ key: 1004, value: 429 }]), tx: approval.APPROVED_TX, gates: [true, true], predicate: AUTHORIZED_PREDICATE });
	return { dir, base, armed };
}
check('E01 the CLI describes the live tree, exits 0 in a state the authorization describes, and writes nothing', () => {
	const r = spawn(MODULE, []);
	assert.strictEqual(r.status, 0, `exit ${r.status}: ${(r.stderr || '').split('\n')[0]}`);
	assert.ok(/^approved_activation_set: (DORMANT|ARMED_APPROVED) — /m.test(r.stdout), r.stdout.split('\n')[0]);
	for (const line of ['gates', 'ApprovedRxEntries', 'ApprovedTxEntries', 'permitted']) {
		assert.ok(r.stdout.includes(line), `the CLI printed no "${line}" line`);
	}
	assert.ok(r.stdout.includes(approval.APPROVED_RX.map(pair).join(' ')), 'the authorized RX list is not printed');
	assert.deepStrictEqual([CONF, TABLE, REGISTER].map(sha), hashesBefore, 'reading the authorization moved a shipped file');
	measure(`E01 CLI: ${r.stdout.split('\n')[0]}`);
});
check('E02 --json reports exactly what readStateIn + classify return', () => {
	const r = spawn(MODULE, ['--json']);
	assert.strictEqual(r.status, 0, `exit ${r.status}: ${(r.stderr || '').split('\n')[0]}`);
	const parsed = JSON.parse(r.stdout);
	const live = approval.readStateIn(ROOT);
	assert.deepStrictEqual(parsed.state.rxPairs, live.rxPairs);
	assert.deepStrictEqual(parsed.state.txPairs, live.txPairs);
	assert.deepStrictEqual([parsed.state.rxGate, parsed.state.txGate], [live.rxGate, live.txGate]);
	assert.strictEqual(parsed.verdict.verdict, approval.classify(live).verdict);
});
check('E03 a mirror armed with EXACTLY the authorized set classifies ARMED_APPROVED and exits 0', () => {
	// The activation bytes — both initializers, both gate lines, the IsOwnerApproved predicate — are now
	// in the shipped tree, and a mirror built out of them by this suite is what proves the authority
	// accepts them as a set rather than accepting the tree it happens to sit in.
	const { dir, base, armed } = makeMirror('authorized');
	try {
		assert.strictEqual(base.verdict, 'DORMANT',
			`the mirror never reached the dormant shape, so the second write proved nothing: ${base.summary} — ${base.findings.join('; ')}`);
		const mirrorState = approval.readStateIn(dir);
		assert.deepStrictEqual(mirrorState.rxPairs, approval.APPROVED_RX.map(asPair), 'the mirror RX list is not the authorized set');
		assert.deepStrictEqual(mirrorState.txPairs, approval.APPROVED_TX.map(asPair));
		assert.deepStrictEqual([mirrorState.rxGate, mirrorState.txGate], [true, true]);
		assert.strictEqual(mirrorState.permitted.present, true, 'the predicate this mirror wrote was not found');
		assert.deepStrictEqual(mirrorState.permitted.rx.map(t => `${t.raw}->${t.logical}`).sort(),
			approval.APPROVED_RX.map(p => `${p.key}->${p.value}`).sort());
		assert.deepStrictEqual(mirrorState.permitted.tx.map(t => `${t.raw}->${t.logical}`).sort(),
			approval.APPROVED_TX.map(p => `${p.value}->${p.key}`).sort());
		assert.strictEqual(armed.verdict, 'ARMED_APPROVED',
			`the authorized bytes are refused: ${armed.findings.join('; ')}`);
		assert.deepStrictEqual(armed.findings, [], 'ARMED_APPROVED carried findings');
		const v = approval.classify(mirrorState);
		assert.deepStrictEqual(v, armed, 'classify(mirrorState) disagrees with the verdict setState returned');
		const r = spawn(path.join(dir, 'tools', 'approved_activation_set.js'), []);
		assert.strictEqual(r.status, 0, `CLI over the armed mirror exited ${r.status}: ${r.stdout.split('\n')[0]}`);
		assert.ok(/ARMED_APPROVED/.test(r.stdout), r.stdout.split('\n')[0]);
		assert.ok(!/FINDING/.test(r.stdout), r.stdout);
		// the mirror is a copy of the shipped files, so an authorized mirror must be byte-identical to
		// them in this state — the one place where agreeing with the tree is the expected result
		for (const rel of [approval.CONF_REL, approval.TABLE_REL, approval.REGISTER_REL]) {
			assert.strictEqual(sha(path.join(dir, rel.split('/').join(path.sep))), sha(path.join(ROOT, rel)),
				`the authorized mirror differs from the shipped tree at ${rel}, so the activation wrote something else`);
		}
	} finally {
		fs.rmSync(dir, { recursive: true, force: true });
	}
});
check('E04 a mirror armed with a section-4 exclusion classifies ARMED_OTHER, names it, and exits 1', () => {
	const { dir, base, armed } = makeMirror('foreign');
	try {
		assert.strictEqual(base.verdict, 'DORMANT', `the mirror never reached the dormant shape: ${base.summary}`);
		assert.strictEqual(armed.verdict, 'ARMED_OTHER');
		assert.notStrictEqual(armed.verdict, base.verdict, 'the mirror changed nothing');
		// everything but the one unapproved pair is the authorized set, so the refusal has one cause:
		// the module may report it twice (the list is not the authorized set, and the pair it names is
		// excluded), but nothing unrelated may appear
		const unrelated = armed.findings.filter(f => !/1004/.test(f));
		assert.deepStrictEqual(unrelated, [],
			`the foreign mirror was refused for reasons other than the excluded pair: ${unrelated.join('; ')}`);
		assert.ok(armed.findings.some(f => /excluded RX 1004->429/.test(f)),
			`the refusal does not name the excluded pair: ${armed.findings.join('; ')}`);
		const r = spawn(path.join(dir, 'tools', 'approved_activation_set.js'), []);
		assert.strictEqual(r.status, 1, `exit ${r.status}`);
		assert.ok(/FINDING .*1004->429/.test(r.stdout), r.stdout);
		// The live tree is untouched by all of this: the mirror is the only armed thing that existed.
		assert.deepStrictEqual([CONF, TABLE, REGISTER].map(sha), hashesBefore, 'a mirror run moved a shipped file');
	} finally {
		fs.rmSync(dir, { recursive: true, force: true });
	}
});
check('E05 the module is a reader: it exports no writer, no spawner and no network primitive', () => {
	const src = fs.readFileSync(MODULE, 'utf8');
	for (const banned of ['writeFileSync', 'appendFile', 'mkdirSync', 'spawnSync', 'execSync', 'createConnection', 'require("child_process")']) {
		assert.ok(!src.includes(banned), `the authorization module contains ${banned}`);
	}
	assert.ok(src.includes("require('fs')"), 'the reader lost its fs import');
	assert.strictEqual(approval.ROOT, ROOT, 'the module resolves its own ROOT differently from this suite');
});

for (const [status, name] of checks) console.log(`${status}  ${name}`);
console.log(`\n${checks.length - FAILED}/${checks.length} authorization-module checks passed — tree state ${approval.classify(approval.readStateIn(ROOT)).verdict}`);
if (FAILED) process.exitCode = 1;
