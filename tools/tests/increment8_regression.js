// Task 12 Increment 8 — Part F regression suite (16 numbered cases).
//
// Every case is offline. The suite never starts a server, never touches a database, never runs a
// client and never writes outside its own temp directory.
//
// Cases 1-9 drive the real tool chain (capture_intake -> evidence_classify -> promotion_review)
// against small fixtures, so the promotion rules are exercised on inputs the shipped v1 corpus
// cannot express. Cases 10-11 drive promotion_decide. Cases 12-13 assert on repository state that the
// whole increment was forbidden to change. Cases 14-15 assert the shipped activation state: until
// Task 13 Increment 24 that state was DORMANT (empty lists, gates off) and these cases proved it; the
// owner lifted it for one bounded set, so they now prove the strictly stronger armed claim — live
// membership equals the authorized set, every named exclusion is demonstrably not live, and the
// offline chain still cannot activate anything by itself. The authorization is READ from
// tools/approved_activation_set.js rather than copied here, so a change to the authorized set shows up
// as a failing case instead of a silently green suite. Case 16 pins the inner-namespace guard.
//
// Case 9 carried the same dormant-era literal as cases 14-15 did ("the shipped review allows nothing")
// and was re-stated the same way: the rule is untouched, the baseline is now derived from what the rule
// forbids — a promotion needs CAPTURE_CONFIRMED on both axes and a pair the shipped resolvers translate
// — because the owner's armed live sessions have put translated traffic into the corpus.
//
// Usage: node tools/tests/increment8_regression.js
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const A = require('../approved_activation_set.js');

const ROOT = path.resolve(__dirname, '..', '..');
const TOOLS = path.join(ROOT, 'tools');
const sha1File = f => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'trth-increment8-'));
const p = (...n) => path.join(TMP, ...n);

const DUMP_V2 = ['time', 'dir', 'phase', 'raw_opcode', 'raw_name', 'raw_name_evidence',
	'logical_opcode', 'logical_name', 'logical_name_evidence', 'mapping_applied', 'scope',
	'pkt_len', 'cap_len', 'truncated', 'flag', 'ip', 'inner_raw_unresolved', 'hex'].join('\t');
const SEEN_V2 = ['first', 'dir', 'raw_opcode', 'raw_name', 'raw_name_evidence', 'logical_opcode',
	'logical_name', 'logical_name_evidence', 'mapping_applied', 'pkt_len', 'flag'].join('\t');
const OUTER = 'AgentServer/OuterGameProtocol';

// ProtocolDump writes "yes"/"no" for the two tri-state columns, so the fixtures do too: a test that
// used "True"/"False" would pass while the real vocabulary was still being read as "unknown".
function dumpRow(o) {
	return ['09:12:0' + (o.n || 1) + '.000', o.dir, o.phase || 'login', String(o.raw),
		o.raw_name || 'x', o.raw_ev || 'csv', String(o.logical), o.logical_name || 'x', 'enum',
		o.map ? 'yes' : 'no', o.scope || OUTER, String(o.pkt), String(o.cap === undefined ? o.pkt : o.cap),
		o.trunc ? 'yes' : 'no', o.flag || '', o.ip || '127.0.0.1', String(o.inner === undefined ? 0 : o.inner),
		o.hex || '00-00'].join('\t');
}
function seenRow(o) {
	return ['09:12:0' + (o.n || 1) + '.000', o.dir, String(o.raw), o.raw_name || 'x', o.raw_ev || 'csv',
		String(o.logical), o.logical_name || 'x', 'enum', o.map ? 'yes' : 'no', String(o.pkt), ''].join('\t');
}

const BOOT_LOG = [
	'2026-11-10 09:12:00.100 +07:00 [INF] Loading Settings.ini........Done',
	'2026-11-10 09:12:00.110 +07:00 [INF] ProtocolDebug=true',
	'2026-11-10 09:12:00.120 +07:00 [INF] ProtocolCaptureFullBody=true ProtocolCaptureMaxBytes=65536 ProtocolDumpMaxFileBytes=0 ProtocolDumpKeepRotations=8',
	'2026-11-10 09:12:00.130 +07:00 [INF] ClientProfileId=R187237 EnableRxTranslation=False EnableTxTranslation=False',
	'2026-11-10 09:12:00.140 +07:00 [INF] EnableXignCode=false',
	'2026-11-10 09:12:00.150 +07:00 [INF] ServerBuild=2026-11-10 09:11',
	'2026-11-10 09:12:03.200 +07:00 [INF] AgentServer is listening on 0.0.0.0:9001',
	'2026-11-10 09:12:04.300 +07:00 [INF] Client protocol version userid:tester01 ver:2498',
].join('\r\n') + '\r\n';

// Files this increment was forbidden to modify, hashed before any case runs so cases 12-15 judge the
// suite against the state the increment inherited rather than whatever an earlier case left behind.
const GUARDED = [
	['manifest', 'AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs'],
	['manifest', 'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs'],
	['manifest', 'AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs'],
	['manifest', 'AgentServer/AgentServer.Structuring.Opcode/ProtocolMappingDescriptor.cs'],
	['manifest', 'AgentServer/AgentServer.Structuring.Opcode/MappingAdmissionCatalog.cs'],
	['manifest', 'AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs'],
	['gates', 'AgentServer/AgentServer/Conf.cs'],
	['gates', 'bin/settings.ini'],
].map(([group, rel]) => ({ group, rel, abs: path.join(ROOT, rel) }))
	.filter(e => fs.existsSync(e.abs));
const GUARDED_START = GUARDED.map(e => sha1File(e.abs));
const hashOf = e => sha1File(e.abs);
const guardedStart = group => GUARDED.map((e, i) => e.group === group ? GUARDED_START[i] : null).filter(v => v);

let caseNo = 0;
const results = [];
function testCase(name, fn) {
	caseNo++;
	const label = 'T' + String(caseNo).padStart(2, '0') + ' ' + name;
	try {
		fn();
		results.push(['PASS', label]);
		console.log('PASS  ' + label);
	} catch (e) {
		results.push(['FAIL', label + '  ->  ' + (e && e.message ? e.message : String(e))]);
		console.log('FAIL  ' + label + '  ->  ' + (e && e.message ? e.message : String(e)));
	}
}

function run(tool, args) {
	return execFileSync(process.execPath, [path.join(TOOLS, tool), ...args],
		{ cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}
function readText(file) {
	try { return fs.readFileSync(file, 'utf8').replace(/^/, ''); } catch (e) { return null; }
}
function readTsv(file) {
	const text = readText(file);
	if (text === null) return null;
	const lines = text.split(/\r?\n/).filter(l => l.trim() !== '');
	if (!lines.length) return [];
	const head = lines[0].split('\t');
	return lines.slice(1).map(l => {
		const cells = l.split('\t');
		const o = {};
		head.forEach((k, i) => { o[k] = cells[i] === undefined ? '' : cells[i]; });
		return o;
	});
}
function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function walkCs(dir, out) {
	if (!fs.existsSync(dir)) return out;
	for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
		const f = path.join(dir, ent.name);
		if (ent.isDirectory()) walkCs(f, out);
		else if (ent.name.endsWith('.cs')) out.push(f);
	}
	return out;
}

// One isolated stage: its own fixture bundle and its own evidence directory, so no case can read
// another case's output and nothing is written into the real reports/Task12/evidence tree.
function stage(name, dumpRows, opts) {
	const o = opts || {};
	const dir = p(name);
	fs.mkdirSync(path.join(dir, 'capture'), { recursive: true });
	const ev = path.join(dir, 'evidence');
	fs.mkdirSync(ev, { recursive: true });
	const dumpFile = path.join(dir, 'capture', 'protocol_dump.tsv');
	fs.writeFileSync(dumpFile, DUMP_V2 + '\r\n'
		+ dumpRows.map(r => typeof r === 'string' ? r : dumpRow(r)).join('\r\n') + '\r\n', 'utf8');
	const args = ['--dump', dumpFile, '--out', ev];
	if (o.seen) {
		const f = path.join(dir, 'capture', 'opcodes_seen.tsv');
		fs.writeFileSync(f, SEEN_V2 + '\r\n' + o.seen.map(seenRow).join('\r\n') + '\r\n', 'utf8');
		args.push('--seen', f);
	} else args.push('--seen', path.join(dir, 'capture', 'opcodes_seen.tsv'));
	if (o.intercept) {
		const f = path.join(dir, 'capture', 'intercept.txt');
		fs.writeFileSync(f, o.intercept, 'utf8');
		args.push('--intercept', f);
	} else args.push('--intercept', path.join(dir, 'capture', 'intercept.txt'));
	const boot = typeof o.bootLog === 'string' ? o.bootLog : BOOT_LOG;
	if (o.bootLog !== false) {
		const info = path.join(dir, 'capture', 'Info');
		fs.mkdirSync(info, { recursive: true });
		fs.writeFileSync(path.join(info, '20261110_091200_Agent.log'), boot, 'utf8');
		args.push('--agentlog', info);
	} else args.push('--agentlog', path.join(dir, 'capture', 'Info'));
	run('capture_intake.js', args);
	if (o.classify !== false) run('evidence_classify.js', ['--evidence', ev]);
	if (o.review !== false) run('promotion_review.js', ['--evidence', ev]);
	return {
		dir, ev, args,
		manifest: () => readJson(path.join(ev, 'intake_manifest.json')),
		records: () => readTsv(path.join(ev, 'capture_records.tsv')),
		rejected: () => readTsv(path.join(ev, 'rejected_rows.tsv')),
		obs: () => readTsv(path.join(ev, 'opcode_observations.tsv')),
		cls: () => readTsv(path.join(ev, 'evidence_classification.tsv')),
		review: () => readTsv(path.join(ev, 'promotion_review.tsv')),
		nameMatched: () => readTsv(path.join(ev, 'name_matched_entries.tsv')) || [],
		summary: () => readJson(path.join(ev, 'promotion_review_summary.json')),
		sessions: () => readJson(path.join(ev, 'sessions.json')),
		history: () => {
			const t = readText(path.join(ev, 'decision_history.jsonl'));
			return t === null ? [] : t.split(/\r?\n/).filter(Boolean).map(JSON.parse);
		},
		state: () => readJson(path.join(ev, 'offline_decisions.json')),
	};
}
const rowOf = (rows, key, val) => rows.filter(r => r[key] === String(val));
const obsOf = (s, dir, wire) => rowOf(s.obs(), 'direction', dir).find(r => r.wire_raw === String(wire)) || null;
const clsOf = (s, dir, wire) => rowOf(s.cls(), 'direction', dir).find(r => r.wire_raw === String(wire)) || null;
const reviewOf = (s, dir, raw, logical) => rowOf(s.review(), 'direction', dir)
	.filter(r => r.raw_wire_opcode === String(raw) && r.logical_opcode === String(logical));
const claimId = r => [r.claim_source, r.direction, r.raw_wire_opcode, r.logical_opcode, r.server_name].join('|');
const SHIPPED_REVIEW = readTsv(path.join(ROOT, 'reports', 'Task12', 'evidence', 'promotion_review.tsv')) || [];

// The pairs the shipped resolvers can translate today, read through the one offline replay of
// BroadTestMappingSet.Build() (tools/explain_broad_mapping_walk.js), which seeds the owner's approved
// lists first. Keyed per direction the way each resolver is keyed: RX by the wire it receives, TX by
// the logical the emitter writes. The review table stores both directions as (raw wire, logical), so
// the TX side has to flip before the lookup means anything.
const shippedTranslation = (() => {
	const w = require(path.join(TOOLS, 'explain_broad_mapping_walk.js'));
	const rx = new Set([...w.rxKept].map(([k, v]) => `${k}->${v}`));
	const tx = new Set([...w.txKept].map(([k, v]) => `${k}->${v}`));
	return {
		rx, tx,
		// The review stores every row as (wire, logical); an RX resolver is keyed by the wire and a TX
		// resolver by the logical it is handed, so the TX lookup has to flip the pair first.
		performs: (dir, raw, logical) => (dir === 'C->S' ? rx : tx).has(
			dir === 'C->S' ? `${raw}->${logical}` : `${logical}->${raw}`),
	};
})();

// A clean, complete, non-identity RX pairing whose name is corroborated by the CSV table and the
// Agent enum, and which the server actually dispatches.
const AVATAR_OK = { n: 1, dir: 'C->S', raw: 1800, logical: 1203, map: true, pkt: 4, hex: '08-07-4B-04',
	raw_name: 'eServer_GET_AVATAR_REQ', logical_name: 'eServer_GET_AVATAR_REQ' };
// Same wire, complete body, mapping exercised — resolving to a different logical than the register
// claims. The number is confirmed; the pairing is not.
const AVATAR_OTHER_LOGICAL = { n: 4, dir: 'C->S', raw: 1800, logical: 999, map: true, pkt: 4,
	hex: '08-07-E7-03', raw_name: 'eServer_GET_AVATAR_REQ', logical_name: 'eServer_UNKNOWN_NAME' };
// Same pairing but the body was clipped by the capture cap: numeric detail without a layout.
const AVATAR_CLIPPED = { n: 2, dir: 'C->S', raw: 1004, logical: 429, map: true, pkt: 734, cap: 256,
	trunc: true, hex: '3C-04-80-00', raw_name: 'eServer_GAME_OPTION_SET_REQ',
	logical_name: 'eServer_SetGameOption' };
// Identity TX row: complete, captured, and proving only that the number 2 was seen on egress.
const LOGIN_OK_ID = { n: 3, dir: 'S->C', raw: 2, logical: 2, map: false, pkt: 263,
	hex: '02-00-C3-01', raw_name: 'eServer_LOGIN_OK_ACK', logical_name: 'eServer_LOGIN_OK_ACK' };

// ---------------------------------------------------------------- the 16 cases

// 1. A valid, complete capture imports, is attributed from the server log, and reaches the top of
//    the numeric ladder.
testCase('valid complete capture import', () => {
	const s = stage('c01', [AVATAR_OK, LOGIN_OK_ID], { seen: [AVATAR_OK], bootLog: BOOT_LOG });
	const m = s.manifest();
	assert.strictEqual(m.counts.rejected_rows, 0, 'a well-formed v2 bundle must not be rejected');
	const dumpInput = m.inputs.find(i => i.kind === 'protocol_dump');
	assert.ok(dumpInput, 'the dump input is listed');
	assert.strictEqual(m.schema_detection[dumpInput.file].schema, 'dump-v2', 'v2 header detected');
	const rec = s.records().find(r => r.wire_raw === '1800' && r.source_kind === 'protocol_dump');
	assert.strictEqual(rec.truncated, 'false', 'the writer says "no"; intake must read that as false, not unknown');
	assert.strictEqual(rec.mapping_applied, 'true');
	assert.strictEqual(rec.namespace_basis, 'outer');
	assert.strictEqual(rec.body_status, 'present');
	// Increment 9J changed this expectation on purpose. The published inventory used to carry a SHA-1
	// of every captured body; for the login-path rows that is a guessable stand-in for the credential
	// payload, so the digest is no longer a published field. The measurement that the evidence ladder
	// consumes stays: the byte count, and the per-wire distinct-body tally.
	assert.ok(!('hex_sha1' in rec), 'the body digest must not be published any more');
	assert.ok(!('hex_text' in rec), 'the payload text must not be published any more');
	assert.strictEqual(rec.hex_bytes, '4', 'the captured body is still measured');
	assert.strictEqual(rec.source_file.replace(/\\/g, '/'), dumpInput.file, 'the row names its own source file');
	assert.strictEqual(dumpInput.sha1.length, 40, 'and the inventory hashes the file it came from');
	const o = obsOf(s, 'C->S', 1800);
	assert.strictEqual(o.body_completeness, 'complete_bodies_present');
	assert.ok(o.namespace_basises.split('|').includes('outer'), o.namespace_basises);
	assert.strictEqual(o.records_non_outer_namespace, '0');
	const c = clsOf(s, 'C->S', 1800);
	assert.strictEqual(c.class, 'CAPTURE_CONFIRMED', 'a complete body confirms the number');
	assert.strictEqual(c.body_completeness, 'complete_bodies_present');
	const sess = s.sessions().server_processes || [];
	assert.strictEqual(sess.length, 1, 'one boot log, one process');
	assert.strictEqual(sess[0].client_protocol_versions[0].client_ver, '2498', 'client version from the boot log');
	assert.strictEqual(sess[0].protocol_debug, 'true');
	assert.strictEqual(sess[0].enable_xigncode, 'false');
	// Dating is provenance, not inference: a dump row carries a clock time and no date, so it is
	// only ever dated against an intercept session window. With no sessions at all nothing is
	// invented; with a window the row is placed in it, or named as outside every window.
	assert.strictEqual(rec.date, '', 'no date is fabricated for a time-only row');
	assert.strictEqual(rec.date_basis, '', 'and no session window exists to date it against');
	const outside = stage('c01b', [AVATAR_OK],
		{ intercept: '===== intercept 2026-11-10 10:00:00 =====\r\n' });
	const recOut = outside.records().find(r => r.wire_raw === '1800' && r.source_kind === 'protocol_dump');
	assert.strictEqual(recOut.date_basis, 'no_session_window',
		'a row earlier than every session is dated as outside, not guessed into one');
	assert.strictEqual(recOut.date, '');
	const inside = stage('c01c', [AVATAR_OK],
		{ intercept: '===== intercept 2026-11-10 09:00:00 =====\r\n' });
	const recIn = inside.records().find(r => r.wire_raw === '1800' && r.source_kind === 'protocol_dump');
	assert.strictEqual(recIn.date_basis, 'intercept_session_window');
	assert.strictEqual(recIn.date, '2026-11-10', 'the window supplies the day the dump row lacks');
});

// 2. A truncated capture cannot qualify for a semantic promotion, however complete everything else
//    about the row looks.
testCase('truncated capture cannot qualify for semantic promotion', () => {
	const s = stage('c02', [AVATAR_CLIPPED]);
	const o = obsOf(s, 'C->S', 1004);
	assert.strictEqual(o.body_completeness, 'all_captured_bodies_truncated');
	assert.strictEqual(o.trunc_true, '1');
	const c = clsOf(s, 'C->S', 1004);
	assert.notStrictEqual(c.class, 'CAPTURE_CONFIRMED', 'a clipped body never tops the ladder');
	assert.ok(/every_captured_body_is_truncated/.test(c.blockers), c.blockers);
	const rows = reviewOf(s, 'C->S', 1004, 429);
	assert.ok(rows.length >= 1, 'the pairing is still claimed and still reviewed');
	assert.strictEqual(rows.filter(r => r.promotion_allowed === 'yes').length, 0, 'a clipped body must never be enough');
	assert.ok(rows.every(r => /no provably complete captured body/.test(r.blocked_because)),
		rows.map(r => r.blocked_because).join(' | '));
	assert.ok(rows.every(r => /full-length captured body/.test(r.missing_promotion_requirements)),
		'the missing list must name the full-length body');
});

// 3. A bundle that never states the client version cannot be attributed to a R187237 session. The
//    tools record the absence instead of inventing an identity, and keep it separate from the data.
testCase('missing client version', () => {
	const s = stage('c03', [AVATAR_OK], { bootLog: false });
	const m = s.manifest();
	assert.strictEqual(m.inputs.filter(i => i.kind === 'agent_info_log').length, 0, 'no Info log may be invented');
	assert.ok(m.missing_inputs.some(i => i.kind === 'agent_info_log'),
		'the absent log is listed as missing: ' + JSON.stringify(m.missing_inputs));
	assert.deepStrictEqual(s.sessions().server_processes, [], 'no server process identity without a log');
	assert.ok(!/"client_ver"/.test(JSON.stringify(s.sessions())), 'no client version is fabricated anywhere');
	// Absence of provenance is a provenance finding, not a data finding: the row is still there.
	const rec = s.records().find(r => r.wire_raw === '1800');
	assert.ok(rec, 'the captured row survives');
	assert.strictEqual(rec.session_id, '', 'and is attributed to no session');
	assert.strictEqual(clsOf(s, 'C->S', 1800).class, 'CAPTURE_CONFIRMED',
		'the number stays what the capture says it is');
	// ...and nothing promotes on evidence that cannot be tied to a client build.
	assert.strictEqual(s.summary().tallies.allowed, 0);
	assert.strictEqual(s.summary().automatic_promotions, 0);
});

// 4. A row whose direction cannot be read is rejected and kept, and creates no directional
//    observation.
testCase('unknown direction', () => {
	const bad = ['09:12:09.000', 'X->Y', 'login', '1801', 'x', 'csv', '1204', 'x', 'enum', 'yes',
		OUTER, '4', '4', 'no', '', '127.0.0.1', '0', '00-00'].join('\t');
	const s = stage('c04', [AVATAR_OK, bad]);
	const rej = s.rejected();
	assert.ok(rej.some(r => /unparsable_direction/.test(r.reason)), 'rejection reason recorded');
	assert.strictEqual(s.manifest().counts.rejected_rows, rej.length, 'rejections counted');
	assert.strictEqual(s.manifest().contract.discarded_rows, 0, 'and counted as kept, not discarded');
	const badRej = rej.find(r => /unparsable_direction/.test(r.reason));
	const kept = s.records().find(r => r.source_line === badRej.source_line);
	assert.ok(kept, 'the row itself survives in the inventory');
	assert.strictEqual(kept.direction, 'unknown', 'an unreadable direction stays unknown');
	assert.ok(!s.records().some(r => r.direction === 'X->Y'),
		'the bad value is never passed through as a direction');
	assert.ok(!obsOf(s, 'X->Y', 1801), 'and it cannot vote on a wire under a made-up direction');
});

// 5. Capture rows whose own scope names a different namespace are not outer-protocol evidence, and
//    rows that state no scope at all are not treated as contradicting one.
testCase('unknown or foreign namespace', () => {
	const inner = Object.assign({}, AVATAR_OK, { scope: 'RoomServer/InnerRoomProtocol' });
	const s = stage('c05', [inner]);
	const o = obsOf(s, 'C->S', 1800);
	assert.strictEqual(o.namespace_basises, 'other');
	assert.strictEqual(o.records_non_outer_namespace, '1');
	const c = clsOf(s, 'C->S', 1800);
	assert.notStrictEqual(c.class, 'CAPTURE_CONFIRMED',
		'a row that says it belongs to another namespace cannot confirm an outer number');
	assert.ok(/captured_scope_is_not_the_outer_namespace/.test(c.blockers), c.blockers);
	const rows = reviewOf(s, 'C->S', 1800, 1203);
	assert.ok(rows.length >= 1);
	assert.ok(rows.every(r => r.promotion_allowed !== 'yes'));
	assert.ok(rows.every(r => r.semantic_class !== 'CAPTURE_CONFIRMED'),
		rows.map(r => r.semantic_class).join(' | '));
	assert.ok(rows.every(r => /different namespace/.test(r.blocked_because)),
		rows.map(r => r.blocked_because).join(' | '));
	assert.ok(rows.every(r => r.namespace === 'OuterGameProtocol' && r.process === 'AgentServer'),
		'the review stays scoped to the process and namespace it was given');
	// a schema with no scope column states nothing; that is an absence, not a contradiction
	const blind = Object.assign({}, AVATAR_OK, { scope: '-' });
	const s2 = stage('c05b', [blind]);
	assert.strictEqual(obsOf(s2, 'C->S', 1800).namespace_basises, 'not_recorded');
	assert.ok(!/captured_scope_is_not_the_outer_namespace/.test(clsOf(s2, 'C->S', 1800).blockers),
		'an unstated scope must not be read as a conflicting scope');
});

// 6. Duplicated capture records add no confidence: the verdict for one row is the verdict for three.
testCase('duplicate capture records', () => {
	const single = stage('c06a', [AVATAR_OK]);
	const triple = stage('c06b', [AVATAR_OK, AVATAR_OK, AVATAR_OK]);
	const a = clsOf(single, 'C->S', 1800), b = clsOf(triple, 'C->S', 1800);
	assert.strictEqual(b.class, a.class, 'a repeat of one file is not independent corroboration');
	const os = obsOf(single, 'C->S', 1800), ot = obsOf(triple, 'C->S', 1800);
	assert.strictEqual(ot.support_protocol_dump, '3', 'the repeats are counted, not silently merged');
	assert.strictEqual(os.support_protocol_dump, '1');
	assert.strictEqual(ot.independent_source_files, '1', 'all three rows come from one file');
	assert.strictEqual(ot.logical_value_count, '1');
	assert.strictEqual(ot.distinct_body_sha1, '1', 'identical bodies collapse to one distinct value');
	const rt = reviewOf(triple, 'C->S', 1800, 1203).map(r => r.promotion_allowed).sort();
	const rs = reviewOf(single, 'C->S', 1800, 1203).map(r => r.promotion_allowed).sort();
	assert.deepStrictEqual(rt, rs, 'duplication cannot change a promotion verdict');
});

// 7. Two different logicals on the same wire are a conflict, and a conflict is never a promotion.
testCase('conflicting opcode observations', () => {
	const s = stage('c07', [AVATAR_OK, AVATAR_OTHER_LOGICAL]);
	const o = obsOf(s, 'C->S', 1800);
	assert.strictEqual(o.logical_value_count, '2');
	const c = clsOf(s, 'C->S', 1800);
	assert.strictEqual(c.class, 'CONFLICT', 'a wire seen with two logicals contradicts itself');
	assert.ok(/wire_observed_with_multiple_logicals/.test(c.blockers), c.blockers);
	assert.strictEqual(c.admission_eligible, 'no');
	const rows = reviewOf(s, 'C->S', 1800, 1203);
	assert.ok(rows.length >= 1);
	assert.ok(rows.every(r => r.promotion_allowed !== 'yes'));
	assert.ok(rows.some(r => r.semantic_class === 'CONFLICT'), rows.map(r => r.semantic_class).join(','));
	assert.strictEqual(s.summary().tallies.allowed, 0);
	assert.strictEqual(s.summary().automatic_promotions, 0);
});

// 8. Numeric capture confirmation without semantic promotion — the distinction the increment turns on.
testCase('numeric capture confirmation without semantic promotion', () => {
	// (a) the number was seen on the wire with a complete body, but the pairing it is claimed for
	//     was never exercised by that capture.
	const s = stage('c08a', [AVATAR_OTHER_LOGICAL]);
	const c = clsOf(s, 'C->S', 1800);
	assert.strictEqual(c.class, 'CAPTURE_CONFIRMED', '1800 was seen on the wire with a complete body');
	assert.ok(/manifest_pair_not_exercised_by_capture/.test(c.blockers), c.blockers);
	const rows = reviewOf(s, 'C->S', 1800, 1203);
	assert.ok(rows.length >= 1);
	assert.ok(rows.every(r => r.numeric_class === 'CAPTURE_CONFIRMED'));
	assert.ok(rows.every(r => r.semantic_class !== 'CAPTURE_CONFIRMED'),
		'the pairing 1800->1203 is not what the capture exercised: '
			+ rows.map(r => r.semantic_class).join(','));
	assert.ok(rows.every(r => r.promotion_allowed !== 'yes'));
	assert.ok(rows.every(r => /semantic mapping not capture-confirmed/.test(r.blocked_because)),
		rows.map(r => r.blocked_because).join(' | '));
	// (b) a capture taken while translation is disabled proves the value put on the wire, not a
	//     reshuffled mapping — and for an identity pair it proves even less.
	const s2 = stage('c08b', [LOGIN_OK_ID]);
	const c2 = clsOf(s2, 'S->C', 2);
	assert.strictEqual(c2.body_completeness, 'complete_bodies_present', 'the body really was complete');
	assert.notStrictEqual(c2.class, 'CAPTURE_CONFIRMED',
		'a complete body alone cannot top the ladder when no mapping was exercised');
	assert.ok(/tx_capture_taken_with_translation_disabled/.test(c2.blockers), c2.blockers);
	const rows2 = reviewOf(s2, 'S->C', 2, 2);
	assert.ok(rows2.length >= 1);
	assert.ok(rows2.every(r => r.mapping_kind === 'identity'));
	assert.ok(rows2.every(r => r.semantic_class !== 'CAPTURE_CONFIRMED'),
		rows2.map(r => r.semantic_class).join(','));
	assert.ok(rows2.every(r => r.promotion_allowed !== 'yes'));
	assert.ok(rows2.some(r => /identity pairing is name\/spec-level only/.test(r.blocked_because)),
		rows2.map(r => r.blocked_because).join(' | '));
	// (c) neither bundle promoted anything, automatically or otherwise.
	for (const st of [s, s2]) {
		assert.strictEqual(st.summary().tallies.allowed, 0);
		assert.strictEqual(st.summary().automatic_promotions, 0);
	}
});

// 9. A NAME_MATCHED claim with no capture behind it stays NAME_MATCHED, whatever the tools run.
testCase('NAME_MATCHED remains NAME_MATCHED', () => {
	// The rule this case pins has not moved; the baseline it was stated against has. It opened with
	// "the shipped review allows nothing", which was only true while both translation gates were false:
	// no capture could then show a resolved logical, so no claim could reach CAPTURE_CONFIRMED. Since
	// Increments 24-25 the owner's armed sessions have put translated, complete-body traffic into the
	// corpus, and the shipped review now allows a bounded population. Dropping the baseline would be
	// relaxing the expectation, so it is re-stated as what the rule actually forbids: a promotion is
	// granted only to a claim the capture confirmed on BOTH axes (never a name agreement), and only for
	// a pair the shipped resolvers translate. The chain still writes nothing into the runtime — that
	// half is cases 13-15, which are unchanged.
	const allowed = SHIPPED_REVIEW.filter(r => r.promotion_allowed === 'yes');
	const what = r => `${r.direction} ${r.raw_wire_opcode}->${r.logical_opcode} ${r.server_name}`;
	assert.deepStrictEqual(allowed.filter(r => r.semantic_class !== 'CAPTURE_CONFIRMED'
		|| r.numeric_class !== 'CAPTURE_CONFIRMED').map(what), [],
		'a claim was promoted without CAPTURE_CONFIRMED on both axes');
	assert.deepStrictEqual(allowed.filter(r => r.name_namespace_basis !== 'OuterName').map(what), [],
		'a claim whose own name is not outer-protocol was promoted');
	assert.deepStrictEqual(allowed.filter(r => !shippedTranslation.performs(r.direction,
		r.raw_wire_opcode, r.logical_opcode)).map(what), [],
		'a promotion was allowed for a pair no shipped resolver translates');
	console.log(`      (case 9: shipped review allows ${allowed.length} promotion(s), all confirmed on both axes and all inside the shipped translation set)`);
	const s = stage('c09', [AVATAR_OK, AVATAR_CLIPPED]);
	// Every uncaptured NAME_MATCHED claim in the shipped corpus, replayed against a bundle that
	// talks about two other wires, must come back with the same class on both axes.
	const captured = new Set(['C->S\t1800', 'C->S\t1004']);
	const sample = SHIPPED_REVIEW.filter(r => r.semantic_class === 'NAME_MATCHED'
		&& r.numeric_class === 'UNKNOWN' && !captured.has(r.direction + '\t' + r.raw_wire_opcode))
		.slice(0, 40);
	assert.ok(sample.length >= 20, 'the corpus must offer uncaptured NAME_MATCHED claims to test');
	const mine = new Map(s.review().map(r => [claimId(r), r]));
	const changed = [];
	for (const ref of sample) {
		const now = mine.get(claimId(ref));
		if (!now) { changed.push(claimId(ref) + ' vanished'); continue; }
		if (now.semantic_class !== 'NAME_MATCHED' || now.numeric_class !== 'UNKNOWN') {
			changed.push(claimId(ref) + ' -> ' + now.numeric_class + '/' + now.semantic_class);
		}
		if (now.promotion_allowed === 'yes') changed.push(claimId(ref) + ' promoted');
	}
	assert.deepStrictEqual(changed, [], 'claims the capture says nothing about changed class:\n  '
		+ changed.join('\n  '));
	const nm = s.nameMatched();
	assert.ok(nm.length > 0, 'the still-name-only list is produced');
	assert.ok(sample.slice(0, 10).every(r => nm.some(x => claimId(x) === claimId(r))),
		'uncaptured claims appear in name_matched_entries.tsv');
	assert.ok(nm.every(r => r.semantic_class === 'NAME_MATCHED' && r.promotion_allowed === 'no'));
});

// 10. An explicit promotion is only possible through an attributed human decision, and the engine
//     gate is not vacuous: with every axis satisfied it does say yes.
testCase('explicit promotion with complete provenance', () => {
	// (a) refusal: no actor, no reason, no evidence — and nothing written by the refused call.
	const cold = p('c10-cold');
	let refused = '';
	try {
		run('promotion_decide.js', ['--out', cold, '--record', '--direction', 'C->S', '--raw', '1800',
			'--logical', '1203', '--class', 'SOURCE_VERIFIED']);
	} catch (e) { refused = String(e.stderr) + String(e.stdout) + e.message; }
	assert.ok(/refusing an unattributed decision/.test(refused), refused);
	assert.strictEqual(fs.existsSync(cold), false, 'the refused call created nothing');

	// (b) the ledger reads the machine review, so it runs against a real staged evidence directory.
	const s = stage('c10', [AVATAR_OK, LOGIN_OK_ID]);
	const out = s.ev;
	const target = reviewOf(s, 'C->S', 1800, 1203).find(r => r.claim_source === 'register');
	assert.ok(target, 'the staged review made the register claim the ledger can cite');
	assert.strictEqual(target.promotion_allowed, 'no', 'the engine blocks it (chain_risk collision)');
	let noOverride = '';
	try {
		run('promotion_decide.js', ['--out', out, '--record', '--actor', 'operator:test',
			'--reason', 'offline re-read', '--evidence', 'promotion_review.tsv', '--direction', 'C->S',
			'--raw', '1800', '--logical', '1203', '--claim-source', 'register', '--class', 'SOURCE_VERIFIED']);
	} catch (e) { noOverride = String(e.stderr) + String(e.stdout) + e.message; }
	assert.ok(/--override-reason/.test(noOverride), noOverride);
	assert.strictEqual(s.history().length, 0, 'the refused override wrote no history');
	// accepted: fully attributed, with the disagreement recorded
	run('promotion_decide.js', ['--out', out, '--record', '--actor', 'operator:test',
		'--reason', 'offline re-read of the dispatch evidence', '--override-reason',
		'chain_risk collision is a design question, not missing evidence', '--evidence',
		'ClientConnection.cs:dispatch,Opcodes.cs:1203', '--direction', 'C->S', '--raw', '1800',
		'--logical', '1203', '--name', 'eServer_GET_AVATAR_REQ', '--claim-source', 'register',
		'--class', 'SOURCE_VERIFIED']);
	const hist = s.history();
	assert.strictEqual(hist.length, 1);
	const entry = hist[0];
	assert.strictEqual(entry.actor, 'operator:test');
	assert.strictEqual(entry.previous_offline_class, '(none: engine review stood)');
	assert.ok(/offline re-read/.test(entry.reason));
	assert.ok(/chain_risk collision/.test(entry.override_reason));
	assert.strictEqual(entry.evidence_refs.length, 2, 'provenance refs kept as given');
	assert.ok(Object.keys(entry.inputs_sha1).length >= 4, 'inputs snapshotted at decision time');
	assert.strictEqual(entry.prev_entry_sha1, 'GENESIS', 'the hash chain starts at genesis');
	assert.ok(entry.entry_sha1 && entry.entry_sha1.length === 40);
	assert.strictEqual(entry.overrides_review, true, 'a decision against a blocked review is marked as one');
	assert.strictEqual(entry.review_row.promotion_allowed, 'no',
		'the engine verdict is kept next to the human one, not replaced by it');
	assert.strictEqual(entry.scope_note,
		'offline classification only; no runtime mapping, manifest, approval list or setting was changed');
	const st = s.state();
	assert.strictEqual(st.automatic_promotions, 0, 'the ledger never promotes by itself');
	assert.strictEqual(st.runtime_modified, false);
	assert.strictEqual(st.approved_entries_populated, false);
	assert.strictEqual(st.targets.length, 1);
	assert.strictEqual(st.targets[0].offline_class, 'SOURCE_VERIFIED');
	assert.strictEqual(st.targets[0].engine_review.promotion_allowed, 'no');
	// (c) the engine gate is satisfiable, so its "no" everywhere else is about evidence.
	const R = require(path.join(TOOLS, 'promotion_review.js'));
	const claim = {
		direction: 'C->S', raw: 1800, logical: 1203, server_name: 'eServer_GET_AVATAR_REQ',
		client_name: 'eServer_GET_AVATAR_REQ', claim_source: 'register',
	};
	const numeric = {
		class: 'CAPTURE_CONFIRMED', body_completeness: 'complete_bodies_present',
		namespace_basises: 'outer', mapping_exercised_matches: () => true, refs: ['r1'],
		logicals: ['1203'], support: '3',
	};
	const ctx = {
		csvNames: new Map([[1800, { name: 'eServer_GET_AVATAR_REQ', evidence: 'CSV_UNIQUE', candidates: '' }]]),
		enumByName: new Map([['eServer_GET_AVATAR_REQ', 1203]]),
		enumByValue: new Map([[1203, ['eServer_GET_AVATAR_REQ']]]),
		dispatchCases: new Set(['eServer_GET_AVATAR_REQ']),
		emitters: new Map(),
		numericByWire: new Map([['C->S\t1800', numeric]]),
		registerByWire: new Map(),
		collisionsByKey: new Map(),
	};
	const verdict = R.reviewClaim(claim, ctx);
	assert.strictEqual(verdict.promotion_allowed, 'yes', 'blocked by: ' + verdict.blocked_because);
	assert.strictEqual(verdict.semantic_class, 'CAPTURE_CONFIRMED');
});

// 11. An offline classification is reversible, and reverting preserves both the evidence and every
//     decision ever made.
testCase('reversible offline classification', () => {
	const s = stage('c11', [AVATAR_OK, LOGIN_OK_ID]);
	const out = s.ev;
	const D = require(path.join(TOOLS, 'promotion_decide.js'));
	// Increment 9B moved the register's wire-2 row to TX, so this identity pairing is now cited by the
	// register instead of the manifest. The case tests reversibility, not which source owns the claim.
	const target = reviewOf(s, 'S->C', 2, 2).find(r => r.claim_source === 'register'
		|| r.claim_source === 'manifest_identity');
	assert.ok(target, 'the staged review made the identity claim the ledger can cite');
	const key = D.targetKey(target);
	const record = (actor, cls, reason) => run('promotion_decide.js', ['--out', out, '--record',
		'--actor', actor, '--reason', reason, '--override-reason', 'offline disagreement recorded',
		'--evidence', 'promotion_review.tsv', '--direction', target.direction, '--raw', target.raw_wire_opcode,
		'--logical', target.logical_opcode, '--claim-source', target.claim_source, '--class', cls]);
	const live = () => s.state().targets.find(t => t.target.key === key);

	record('op:a', 'SOURCE_VERIFIED', 'first read');
	const d1 = s.history()[0].decision_id;
	assert.strictEqual(live().offline_class, 'SOURCE_VERIFIED');
	assert.strictEqual(live().effective_decision_id, d1);
	// a second read supersedes the first; the first stays in the file
	record('op:b', 'NAME_MATCHED', 'second read');
	const h2 = s.history();
	assert.strictEqual(h2.length, 2);
	assert.strictEqual(h2[1].supersedes_decision_id, d1);
	assert.strictEqual(h2[1].previous_offline_class, 'SOURCE_VERIFIED');
	assert.strictEqual(live().offline_class, 'NAME_MATCHED');
	// reverting uncovers the decision it replaced without deleting anything
	const revertOut = run('promotion_decide.js', ['--out', out, '--revert', h2[1].decision_id,
		'--actor', 'op:c', '--reason', 'second read was wrong']);
	assert.ok(/reverted /.test(revertOut), revertOut);
	const h3 = s.history();
	assert.strictEqual(h3.length, 3, 'history is append-only: all three entries survive');
	assert.strictEqual(h3[2].action, 'revert');
	assert.strictEqual(h3[2].reverts_decision_id, h2[1].decision_id);
	assert.strictEqual(h3[2].restores_decision_id, d1);
	assert.strictEqual(h3[2].reverted_decision_snapshot.decision_id, h2[1].decision_id,
		'the undone decision is copied into the revert, so nothing is lost');
	assert.strictEqual(h3[1].offline_class, 'NAME_MATCHED', 'the undone decision is still on disk');
	assert.strictEqual(live().offline_class, 'SOURCE_VERIFIED', 'the revert uncovers what it replaced');
	assert.deepStrictEqual(live().reverted_ids, [h2[1].decision_id]);
	assert.strictEqual(live().history_ids.length, 3);
	// reverting the last live decision hands the verdict back to the engine review
	run('promotion_decide.js', ['--out', out, '--revert', d1, '--actor', 'op:c',
		'--reason', 'withdraw the offline class entirely']);
	assert.strictEqual(live().offline_class, '(none: engine review stands)');
	assert.strictEqual(live().effective_decision_id, null);
	assert.strictEqual(live().engine_review.promotion_allowed, 'no',
		'with no offline decision, the blocked engine verdict is what stands');
	assert.strictEqual(s.history().length, 4);
	// a revert of a revert is refused rather than rewriting history
	let refused = '';
	try {
		run('promotion_decide.js', ['--out', out, '--revert', s.history()[2].decision_id,
			'--actor', 'op:d', '--reason', 'should not be allowed']);
	} catch (e) { refused = String(e.stderr) + e.message; }
	assert.ok(/reverting a revert would rewrite history/.test(refused), refused);
	// the chain verifies, and says plainly that it changed nothing that runs
	run('promotion_decide.js', ['--out', out, '--verify']);
	const verify = readJson(path.join(out, 'decision_history_verify.json'));
	assert.strictEqual(verify.history_chain_integrity, 'OK', JSON.stringify(verify.history_problems));
	assert.deepStrictEqual(verify.evidence_inputs_missing, []);
	assert.deepStrictEqual(verify.decisions_whose_evidence_changed_since_recording, []);
	assert.strictEqual(verify.runtime_modified, false);
	assert.strictEqual(verify.manifest_modified, false);
	assert.strictEqual(verify.approved_entries_populated, false);
	// and editing one history line afterwards is detectable rather than silent
	const file = path.join(out, 'decision_history.jsonl');
	const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
	lines[1] = lines[1].replace('"offline_class":"NAME_MATCHED"', '"offline_class":"CAPTURE_CONFIRMED"');
	fs.writeFileSync(file, lines.join('\n') + '\n', 'utf8');
	let broke = false;
	try { run('promotion_decide.js', ['--out', out, '--verify']); } catch (e) { broke = true; }
	assert.ok(broke, 'an edited history line must make --verify fail');
	const v2 = readJson(path.join(out, 'decision_history_verify.json'));
	assert.strictEqual(v2.history_chain_integrity, 'BROKEN');
	assert.ok(v2.history_problems.some(pr => /edited/.test(pr)), JSON.stringify(v2.history_problems));
});

// 12. The original evidence is never modified: the capture artifacts are byte-identical before and
//     after every tool in the chain, and a temp-dir run leaves the real evidence tree untouched.
testCase('original evidence remains unchanged', () => {
	const inputs = ['bin/Logs/Agent/protocol_dump.tsv', 'bin/Logs/Agent/opcodes_seen.tsv',
		'bin/Logs/Agent/intercept.txt'].map(f => path.join(ROOT, f));
	const realEv = path.join(ROOT, 'reports', 'Task12', 'evidence');
	const watched = ['capture_records.tsv', 'opcode_observations.tsv', 'evidence_classification.tsv',
		'promotion_review.tsv', 'intake_manifest.json'].map(f => path.join(realEv, f));
	const beforeIn = inputs.map(sha1File);
	const beforeOut = watched.map(sha1File);
	// run the whole chain against a temp bundle
	const s = stage('c12', [AVATAR_OK, AVATAR_CLIPPED, LOGIN_OK_ID],
		{ seen: [AVATAR_OK], bootLog: BOOT_LOG });
	assert.ok(fs.existsSync(path.join(s.ev, 'promotion_review.tsv')));
	// and re-run against the real inputs, into a temp evidence dir
	const tmpEv = p('c12-real');
	fs.mkdirSync(tmpEv, { recursive: true });
	run('capture_intake.js', ['--out', tmpEv]);
	run('evidence_classify.js', ['--evidence', tmpEv]);
	run('promotion_review.js', ['--evidence', tmpEv]);
	assert.deepStrictEqual(inputs.map(sha1File), beforeIn, 'a capture artifact was modified');
	assert.deepStrictEqual(watched.map(sha1File), beforeOut,
		'the real evidence tree was rewritten by a temp-dir run');
	// A fresh render is compared with the published corpus as a SUPERSET, not as an equality, and the
	// reason is measured rather than argued: the corpus's three inputs are live runtime files. The
	// owner's sessions append to them, the intake tool also reads the archived `.pre-current-schema`
	// copies, and since Increment 24 an armed RX translation records a mapped logical beside the raw the
	// dormant capture recorded — so the published observation `217 -> {217}` renders today as
	// `217 -> {217, 716}`. Byte equality here could only be bought by rewriting historical evidence, which
	// this campaign forbids. What replaces it is strictly stronger than the equality it retires: the chain
	// is deterministic over one input state (two renders, identical), every published observation is still
	// accounted for, no published key or logical value is lost, and every value the fresh render adds to a
	// published observation has to be a mapping the shipped code can actually perform — an unexplained
	// widening fails.
	//
	// Since Task 14 "enable all" there are three such sources, and this case names all three and counts
	// them separately: the owner's authorized pairs (tools/approved_activation_set.js, read live), the
	// configuration-selected broad test table, and — since Task 14.7 — the shipped manifest's own identity
	// rows, where a wire needs no translation because its logical is its number. The second is NOT read
	// from bin/settings.ini — a deployment
	// switch must not be able to silence a guard over published evidence — it is replayed from the shipped
	// manifest, the authorized pairs and the demand seeding, which is exactly what
	// AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs does.
	const tmpEv2 = p('c12-real2');
	fs.mkdirSync(tmpEv2, { recursive: true });
	run('capture_intake.js', ['--out', tmpEv2]);
	run('evidence_classify.js', ['--evidence', tmpEv2]);
	run('promotion_review.js', ['--evidence', tmpEv2]);
	const tsvRows = f => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n').split('\n').filter(Boolean).slice(1).map(l => l.split('\t'));
	for (const f of ['opcode_observations.tsv', 'evidence_classification.tsv', 'promotion_review.tsv']) {
		assert.strictEqual(fs.readFileSync(path.join(tmpEv2, f), 'utf8'),
			fs.readFileSync(path.join(tmpEv, f), 'utf8'), f + ' is not reproducible from one fixed input state');
	}
	// The replay is an explanation only while it is the same table the compiled code builds, so its
	// populations are pinned to the numbers the C# side asserts of that table
	// (Task14InventoryRoutingAcceptance A08/A09: 470 RX / 471 TX kept, 164/162 excluded — TX moved there when
	// Task 14.8's three item-answer demands displaced three rivals and re-admitted one chain-vetoed row).
	// A manifest edit that moves the walk turns this case red rather than quietly re-classifying a widening
	// as explained.
	const WALK = require('../explain_broad_mapping_walk.js');
	assert.strictEqual(WALK.rxKept.size, 470, 'the offline replay no longer keeps the 470 broad RX pairs the compiled table is asserted to hold');
	assert.strictEqual(WALK.txKept.size, 471, 'the offline replay no longer keeps the 471 broad TX pairs the compiled table is asserted to hold');
	assert.strictEqual(WALK.rxExcluded, 164, 'the offline replay no longer excludes the 164 broad RX pairs the compiled table is asserted to exclude');
	assert.strictEqual(WALK.txExcluded, 162, 'the offline replay no longer excludes the 162 broad TX pairs the compiled table is asserted to exclude');
	let authWidened = 0, broadWidened = 0, identityWidened = 0, passThroughWidened = 0;
	// A third explanation the walk replay cannot give: the shipped manifest declares a wire whose logical
	// IS its own number (102 of the 735 entries, Channel Info's 1811 among them since Task 14.7 moved that
	// logical to Shu). Such a frame needs no table pair — the resolver leaves it alone and records
	// mapping_applied=false — so an observation widening to the raw itself is not a mapping at all. It is
	// accepted only on those three conditions together: value equals the wire, exactly one manifest entry
	// declares that number as both sides, and the fresh render's own mapping_applied column says false.
	// Anything else stays a failure, so this does not soften the guard; it names a second real source.
	const identityCount = new Map();
	for (const e of WALK.entries) if (e.raw === e.logical) identityCount.set(e.raw, (identityCount.get(e.raw) || 0) + 1);
	// Prove the third explanation is a live path, not a dead branch: raw 1811 is the pair Task 14.7 made
	// identity, the register holds frames of it recorded untranslated, and that is exactly what the
	// branch below accepts. Before Task 14.7 the manifest gave 1811 logical 1979, so this fails red.
	assert.strictEqual(identityCount.get(1811), 1,
		'1811 is no longer declared exactly once as raw == logical, so the identity attribution explains nothing');
	assert.ok(fs.readFileSync(path.join(tmpEv, 'opcode_observations.tsv'), 'utf8')
		.split(/\r?\n/).some(l => l.startsWith('C->S\t1811\t') && l.split('\t')[13].includes('false')),
		'no fresh render records an untranslated 1811 frame, so the identity attribution explains nothing');
	// A fourth source, and the owner's newest session is the row that needs it: a frame the shipped table
	// CANNOT translate. `S->C 256 -> {256}` beside mapping_applied=false is
	// eServer_STAT_SYSTEM_PAY_PAGE_RESULT_ACK (Opcodes.cs:742 is 256) leaving with no pair to move it: the TX
	// walk has no key 256, because the manifest declares that answer at (794, 256)
	// (R187237OpcodeTable.cs:288) and the client's own CSV puts it on wire 794 (csv:788, evidence b4).
	// Pass-through is therefore the ONLY thing the compiled resolver can do with that number, which is what
	// makes this an explanation rather than an amnesty: the branch below demands the row's own
	// mapping_applied=false AND that the direction the row states has no kept pair for the number. A frame
	// the table COULD have translated and did not still fails, and NOTICE_MSG_ACK is the control — logical
	// 1035 IS a kept TX key (1035 -> 256), so a widening to it cannot be attributed here. The defect this
	// branch describes is real and is registered as DW-024 / PAYPAGE-1, not smoothed: demanding
	// TX 256 -> 794 was measured to evict that live notice route (2 rows, 2 connections, map=yes).
	const metaCol = { 'opcode_observations.tsv': 13, 'evidence_classification.tsv': 14 };
	for (const f of ['opcode_observations.tsv', 'evidence_classification.tsv']) {
		const fresh = new Map(tsvRows(path.join(tmpEv, f)).map(r => [r[0] + '|' + r[1], new Set(String(r[2]).split('|'))]));
		const freshMap = new Map(tsvRows(path.join(tmpEv, f))
			.map(r => [r[0] + '|' + r[1], new Set(String(r[metaCol[f]]).split('|'))]));
		for (const r of tsvRows(path.join(realEv, f))) {
			const k = r[0] + '|' + r[1];
			const got = fresh.get(k);
			assert.ok(got, `${f}: the published observation ${k} is missing from a fresh render`);
			for (const v of String(r[2]).split('|')) {
				assert.ok(got.has(v), `${f}: a fresh render lost the published logical ${v} of ${k}`);
			}
			for (const v of got) {
				if (r[2].split('|').includes(v)) continue;
				const raw = Number(r[1]), logical = Number(v);
				// The direction the row itself states decides which resolver can have produced the pair: a
				// C->S wire is translated by the RX table, an S->C wire is emitted from the TX table. Before
				// Task 14 this case accepted the authorized pair in either orientation whatever the direction;
				// matching on the stated direction is the narrower claim, and every widening in the current
				// corpus satisfies it.
				const byRx = r[0] === 'C->S';
				if (logical === raw && identityCount.get(raw) === 1 && freshMap.get(k).has('false')) {
					identityWidened++;
					continue;
				}
				// The fourth attribution: no mapping was possible in this direction for this number, so the
				// fresh render records the raw itself and mapping_applied=false. Narrower than identity's
				// condition in one respect (it asks the walk, not the manifest) and it never accepts a value
				// that differs from the wire.
				if (logical === raw && freshMap.get(k).has('false')
					&& (byRx ? !WALK.rxKept.has(raw) : !WALK.txKept.has(logical))) {
					passThroughWidened++;
					continue;
				}
				if (byRx ? A.APPROVED_RX.some(p => p.key === raw && p.value === logical)
					: A.APPROVED_TX.some(p => p.value === raw && p.key === logical)) {
					authWidened++;
					continue;
				}
				assert.ok(byRx ? WALK.rxKept.get(raw) === logical : WALK.txKept.get(logical) === raw,
					`${f}: ${k} gained logical ${v}, which neither the owner's authorized set nor the broad test`
					+ ' table replayed from the shipped manifest produces — an unexplained change to observed evidence');
				broadWidened++;
			}
		}
	}
	// Prove the fourth attribution is a live path with a real control, the way 1811 is proved above: TX key
	// 256 must not exist in the kept table (else the pass-through claim is false), TX key 1035 must (else the
	// notice route this attribution refuses to excuse has gone away), and at least one widening must actually
	// have been attributed this way (else the branch is dead code and the S->C 256 row is still unexplained).
	assert.strictEqual(WALK.txKept.get(256), undefined,
		'TX logical 256 is now translatable, so the pay-page pass-through this case attributes needs re-arguing');
	assert.strictEqual(WALK.txKept.get(1035), 256,
		'NOTICE_MSG_ACK no longer keeps 1035 -> 256, so the fourth attribution has lost its negative control');
	assert.ok(passThroughWidened >= 1,
		'nothing was attributed to pass-through while S->C 256 still widens to {1035, 256} — the branch is dead');
	const reviewKeys = new Set(tsvRows(path.join(tmpEv, 'promotion_review.tsv')).map(r => r.slice(0, 9).join('|')));
	const reviewLost = tsvRows(path.join(realEv, 'promotion_review.tsv')).filter(r => !reviewKeys.has(r.slice(0, 9).join('|')));
	assert.deepStrictEqual(reviewLost.map(r => r.slice(0, 9).join('|')), [],
		`promotion_review.tsv lost ${reviewLost.length} published review row(s)`);
	console.log(`      (case 12: ${authWidened} authorized + ${broadWidened} broad-test-table mapping(s) + ${identityWidened} shipped-manifest identity(ies) + ${passThroughWidened} unmappable pass-through(s) widen the published observations; nothing lost)`);
	// and the tool's own guard: it reports zero drift and zero inputs modified
	const m = readJson(path.join(tmpEv, 'intake_manifest.json'));
	assert.strictEqual(m.contract.inputs_modified, 0);
	assert.deepStrictEqual(m.read_only_check.drifted_files, []);
	assert.ok(m.read_only_check.verified_files >= 3, 'the read-only check actually looked at the inputs');
});

// 13. The runtime mapping manifest is untouched: every mapping-bearing file is byte-identical after
//     the whole suite has run.
testCase('runtime mapping manifest remains unchanged', () => {
	const manifest = GUARDED.filter(e => e.group === 'manifest');
	assert.ok(manifest.length >= 6, 'the manifest set was located: ' + manifest.length);
	const start = guardedStart('manifest');
	const now = manifest.map(hashOf);
	const drifted = manifest.filter((e, i) => now[i] !== start[i]).map(e => e.rel);
	assert.deepStrictEqual(drifted, [], 'a mapping-bearing file changed during the suite');
	// the manifest itself still declares the shipped row count; case 14 judges its approval lists
	const table = readText(path.join(ROOT,
		'AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs'));
	assert.strictEqual((table.match(/new Entry\("/g) || []).length, 735, 'the manifest row count moved');
});

// 14. The approval lists hold exactly the owner's authorized set and no named exclusion — these lists,
//     together with the case-15 gates, are the only thing that can put a pair into runtime
//     translation. Pre-Increment 24 this case proved both lists empty; the armed replacement is the
//     narrower, stronger claim: set equality with the authorization, the canonical declaration form,
//     and no excluded pair present. Nothing may write to a list at runtime — that check is unchanged.
testCase('Approved RX/TX entries are exactly the authorized set', () => {
	const table = readText(path.join(ROOT,
		'AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs'));
	const state = A.readStateIn(A.ROOT);
	const asText = list => list.map(p => p.key + '->' + p.value).join(' ') || '(empty)';
	const squeeze = s => s.replace(/\s+/g, ' ').trim();
	for (const [name, live, authorized, initializer] of [
		['ApprovedRxEntries', state.rxPairs, A.APPROVED_RX, state.rxInitializer],
		['ApprovedTxEntries', state.txPairs, A.APPROVED_TX, state.txInitializer],
	]) {
		const decl = new RegExp('IReadOnlyList<KeyValuePair<ushort, ushort>>\\s+' + name
			+ '\\s*=\\s*(new List<KeyValuePair<ushort, ushort>>.*\\.AsReadOnly\\(\\));').exec(table);
		assert.ok(decl, name + ' is no longer a read-only KeyValuePair<ushort, ushort> list declaration');
		assert.strictEqual(squeeze(decl[1]), squeeze(A.initializerFor(authorized)),
			name + ' is not written in the canonical form of the authorized set: ' + squeeze(decl[1]));
		assert.strictEqual(squeeze(initializer), squeeze(A.initializerFor(authorized)),
			name + ': the initializer the reader parsed differs from the one written above');
		assert.strictEqual(live.length, authorized.length,
			name + ' holds ' + live.length + ' pairs, the authorization approves ' + authorized.length);
		assert.ok(A.sameSet(live, authorized),
			name + ' membership is not the authorized set: live ' + asText(live) + ' vs authorized ' + asText(authorized));
	}
	// A section 4 exclusion appearing in a shipped list is a finding, and an exclusion with no
	// authorized logical side (RX 363) must not be an approval key at all.
	for (const ex of A.EXCLUDED_RX) {
		if (ex.value === null) {
			assert.ok(!state.rxPairs.some(p => p.key === ex.key),
				'excluded RX raw ' + ex.key + ' is an approval key with no authorization behind it');
			continue;
		}
		assert.ok(!state.rxPairs.some(p => p.key === ex.key && p.value === ex.value),
			'excluded RX ' + ex.key + '->' + ex.value + ' (' + ex.name + ') is in the shipped approval list');
	}
	for (const ex of A.EXCLUDED_TX) {
		assert.ok(!state.txPairs.some(p => p.key === ex.key && p.value === ex.value),
			'excluded TX ' + ex.key + '->' + ex.value + ' (' + ex.name + ') is in the shipped approval list');
	}
	// The whole shipped activation state, gates and register permission included, is the authorized
	// armed state: ARMED_OTHER would mean somebody widened or narrowed it without an authorization.
	const verdict = A.classify(state);
	assert.strictEqual(verdict.verdict, 'ARMED_APPROVED',
		verdict.verdict + ' — ' + verdict.summary + ' | ' + verdict.findings.join('; '));
	const writers = [];
	for (const dir of ['AgentServer', 'RoomServer']) {
		for (const f of walkCs(path.join(ROOT, dir), [])) {
			const text = readText(f);
			for (const m of text.matchAll(/Approved(?:Rx|Tx)Entries\s*\.\s*(?:Add|Insert|Remove|Clear|AddRange)\s*\(/g)) {
				writers.push(path.relative(ROOT, f).replace(/\\/g, '/') + ': ' + m[0]);
			}
		}
	}
	assert.deepStrictEqual(writers, [], 'something writes to an approval list: ' + writers.join('; '));
	// and the four evidence-chain tools write nothing but their own evidence directory.
	// (gen_r187237_opcode_table.js is deliberately excluded: it is the Increment-2 generator that
	// produced the manifest, not part of the offline review chain this increment added.)
	const chainTools = ['capture_intake.js', 'evidence_classify.js', 'promotion_review.js', 'promotion_decide.js'];
	const offenders = [];
	for (const t of chainTools) {
		const text = readText(path.join(TOOLS, t));
		assert.ok(text !== null, 'the chain tool exists: ' + t);
		for (const m of text.matchAll(/(appendFileSync|writeFileSync)\s*\(\s*([^\n]{0,150})/g)) {
			if (/R187237OpcodeTable|Opcodes\.cs|settings\.ini|Conf\.cs|LoginPathRegister/.test(m[0])) {
				offenders.push(t + ': ' + m[0]);
			}
		}
	}
	assert.deepStrictEqual(offenders, [], 'an offline tool writes runtime code: ' + offenders.join('; '));
});

// 15. Nothing in the offline chain can activate a mapping by itself. Before Increment 24 this case
//     proved the gates were off; the armed tree's honest replacement is the narrower claim that the
//     gates are exactly what the authorization says, that the deployed ini carries them (Form1.cs:646-649
//     re-reads both from settings.ini on every start and a missing key means false), that descriptor
//     activation permission extends to exactly the authorized six and to no exclusion, that full-body
//     capture in the deployed ini is only acceptable with the redaction safeguards and the size bounds
//     intact, and that the write fence is still enforced rather than documented.
testCase('activation is bounded by the authorization, not by the offline chain', () => {
	const conf = readText(path.join(ROOT, 'AgentServer/AgentServer/Conf.cs'));
	const state = A.readStateIn(A.ROOT);
	for (const [gate, expected] of [['EnableRxTranslation', A.GATES.rx], ['EnableTxTranslation', A.GATES.tx]]) {
		const m = new RegExp('public static bool ' + gate + ' = (true|false);').exec(conf);
		assert.ok(m, gate + ' is no longer the plain bool declaration Form1.ReadSettings overwrites');
		assert.strictEqual(m[1], String(expected),
			gate + ' compiled default is ' + m[1] + '; the authorization says ' + expected);
	}
	assert.ok(/public static bool ProtocolCaptureFullBody = false;/.test(conf),
		'full-body capture must stay off by default');
	// The deployed ini is what a running server is gated by. Only the two gate keys are read out of it,
	// and only their names and booleans are ever printed: the same file carries the database password.
	const ini = readText(path.join(ROOT, 'bin/settings.ini'));
	for (const [gate, expected] of [['EnableRxTranslation', A.GATES.rx], ['EnableTxTranslation', A.GATES.tx]]) {
		const m = new RegExp('^' + gate + '\\s*=\\s*(\\S+)', 'm').exec(ini);
		assert.ok(m, 'bin/settings.ini omits ' + gate + ', so Form1.ReadSettings would reset that gate to'
			+ ' false at every start whatever Conf.cs declares');
		assert.strictEqual(String(m[1]).toLowerCase(), String(expected).toLowerCase(),
			'bin/settings.ini sets ' + gate + ' against the authorization');
	}
	// Full-body capture is the one deployed setting this campaign has changed, so this is the bounded claim
	// that replaces the stale one. Until the owner's authorized live session the ini kept capture off and the
	// line here proved it; that session asked for whole bodies, and Task 14 §3 permits them only while the
	// approved capture configuration and the credential redaction safeguards remain in place. So the key is
	// read by name — a substring test is how an instrument mistakes a comment for a setting, and ini:32 is a
	// comment that says ProtocolCaptureFullBody=false — and when it is on, the four things that make that
	// safe are required of the shipped source and of the same ini. Off remains acceptable; this branch only
	// ever adds conditions, it cannot excuse a missing safeguard.
	const iniValue = key => { const m = new RegExp('^' + key + '\\s*=\\s*(\\S+)', 'm').exec(ini); return m ? m[1].toLowerCase() : null; };
	const fullBody = iniValue('ProtocolCaptureFullBody');
	assert.ok(fullBody === null || fullBody === 'true' || fullBody === 'false',
		'bin/settings.ini declares ProtocolCaptureFullBody=' + fullBody + ', which Form1.ReadSettings would parse as a bool');
	if (fullBody === 'true') {
		const dump = readText(path.join(ROOT, 'AgentServer/AgentServer.Network/ProtocolDump.cs'));
		assert.ok(/bool redact = CaptureRedactionPolicy\.IsSensitive\(wire, logical\)/.test(dump)
			&& /CaptureRedactionPolicy\.IsUnclassifiable\(/.test(dump),
			'capture is ON while ProtocolDump.cs no longer withholds both sensitive and unclassifiable frames');
		assert.ok(/string hex = redact \? CaptureRedactionPolicy\.RedactedBodyMarker : Hex\(body, cap\)/.test(dump)
			&& /int cap = redact \? 0 : ResolveCaptureBytes\(/.test(dump),
			'capture is ON while a redacted frame can still reach the hex encoder with a non-zero window');
		const capBytes = Number(iniValue('ProtocolCaptureMaxBytes'));
		assert.ok(Number.isInteger(capBytes) && capBytes >= 256 && capBytes <= 4 * 1024 * 1024,
			'ProtocolCaptureMaxBytes=' + iniValue('ProtocolCaptureMaxBytes') + ' is outside the [256, 4 MiB] band the shipped clamp enforces');
		const maxFile = Number(iniValue('ProtocolDumpMaxFileBytes'));
		const rotations = Number(iniValue('ProtocolDumpKeepRotations'));
		assert.ok(Number.isInteger(maxFile) && maxFile > 0 && Number.isInteger(rotations) && rotations >= 1,
			'capture ON needs a bounded dump: ProtocolDumpMaxFileBytes=' + iniValue('ProtocolDumpMaxFileBytes')
			+ ' ProtocolDumpKeepRotations=' + iniValue('ProtocolDumpKeepRotations'));
		console.log(`      (case 15: full-body capture is ON in the deployed ini — ${capBytes} B/row, ${maxFile} B x ${rotations} rotations, redaction rule read from ProtocolDump.cs)`);
	}
	// Capture is an observer and must stay one: none of the files the resolvers build their tables from
	// reads a capture setting, so no evidence switch can ever steer a mapping.
	for (const f of ['R187237OpcodeTable.cs', 'OpcodeRxResolver.cs', 'OpcodeTxResolver.cs',
		'ProtocolProfile.cs', 'BroadTestMappingSet.cs', 'ActivationCandidateSet.cs']) {
		assert.ok(!/ProtocolCapture/.test(readText(path.join(ROOT, 'AgentServer/AgentServer.Structuring.Opcode', f))),
			f + ' reads a capture setting, so a diagnostic flag would be part of the mapping path');
	}
	// every gate-bearing file is still byte-identical to the state the increment inherited
	const gateFiles = GUARDED.filter(e => e.group === 'gates');
	assert.deepStrictEqual(gateFiles.map(hashOf), guardedStart('gates'),
		'a gate-bearing file changed during the suite: ' + JSON.stringify(gateFiles.map(e => e.rel)));
	// The only path from a gate to a live mapping is: config gate -> ProtocolProfile.Create ->
	// FromManifest -> the approval list, so an armed gate translates exactly the case-14 set and
	// nothing else; the offline chain reaches none of those three.
	const OPCODE_DIR = 'AgentServer/AgentServer.Structuring.Opcode/';
	const profile = readText(path.join(ROOT, OPCODE_DIR + 'ProtocolProfile.cs'));
	assert.ok(/OpcodeRxResolver\.FromManifest\(rxTranslationEnabled\)/.test(profile),
		'ProtocolProfile no longer builds RX translation straight from the gate');
	assert.ok(/OpcodeTxResolver\.FromManifest\(txTranslationEnabled\)/.test(profile),
		'ProtocolProfile no longer builds TX translation straight from the gate');
	assert.ok(/OpcodeRxResolver\.Disabled/.test(profile) && /OpcodeTxResolver\.Disabled/.test(profile),
		'the conservative no-op default must stay reachable');
	for (const [file, list] of [['OpcodeRxResolver.cs', 'ApprovedRxEntries'],
		['OpcodeTxResolver.cs', 'ApprovedTxEntries']]) {
		const src = readText(path.join(ROOT, OPCODE_DIR + file));
		assert.ok(new RegExp('FromManifest\\(bool enabled\\)\\s*\\{\\s*return new \\w+\\(enabled,\\s*'
			+ 'R187237OpcodeTable\\.' + list + '\\)').test(src),
			file + ' takes its pairs from somewhere other than ' + list);
	}
	// Descriptor activation permission is granted by one readable predicate. Increment 24 granted it to
	// exactly the six authorized rows, so the granted set is compared with those six and every named
	// exclusion that exists as a register row must be outside it.
	const register = readText(path.join(ROOT, OPCODE_DIR + 'LoginPathRegister.cs'));
	const permitted = A.parsePermitted(register);
	assert.ok(permitted.present,
		'the register grants activation permission some other way than IsOwnerApproved, so the granted set is not readable');
	const gotRows = A.descriptorRows(register);
	const granted = permitted.rx.map(t => 'Rx:' + t.raw + ':' + t.logical)
		.concat(permitted.tx.map(t => 'Tx:' + t.raw + ':' + t.logical)).sort();
	const want = A.PERMITTED_DESCRIPTORS.map(d => d.direction + ':' + d.raw + ':' + d.logical).sort();
	assert.deepStrictEqual(granted, want,
		'the register permits ' + granted.join(' ') + ', the authorization permits ' + want.join(' '));
	const rowIsPermitted = (direction, raw, logical) =>
		gotRows.some(r => r.direction === direction && r.raw === raw && r.logical === logical)
			&& granted.indexOf(direction + ':' + raw + ':' + logical) >= 0;
	for (const ex of A.EXCLUDED_RX) {
		const row = gotRows.find(r => r.direction === 'Rx' && r.raw === ex.key);
		const claim = 'excluded RX ' + ex.key + (row ? ' is permitted as register row '
			+ row.raw + '->' + row.logical : ' has no RX register row');
		assert.ok(!row || !rowIsPermitted('Rx', row.raw, row.logical), claim);
	}
	for (const ex of A.EXCLUDED_TX) {
		const row = gotRows.find(r => r.direction === 'Tx' && r.logical === ex.key);
		const claim = 'excluded TX logical ' + ex.key + (row ? ' is permitted as register row '
			+ row.raw + '->' + row.logical : ' has no TX register row');
		assert.ok(!row || !rowIsPermitted('Tx', row.raw, row.logical), claim);
	}
	// write fence: promotion_decide refuses to point at runtime code
	let refused = '';
	try {
		run('promotion_decide.js', ['--out', path.join(ROOT, 'AgentServer'), '--record',
			'--actor', 'fence-test', '--reason', 'must be refused', '--evidence', 'x',
			'--direction', 'C->S', '--raw', '1800', '--logical', '1203', '--class', 'SOURCE_VERIFIED']);
	} catch (e) { refused = String(e.stdout) + String(e.stderr) + e.message; }
	assert.ok(/refusing to write decisions inside a runtime tree/.test(refused), refused);
	// the suite itself proved it: every case wrote only under TMP
	const realEv = path.join(ROOT, 'reports', 'Task12', 'evidence');
	const extra = fs.readdirSync(realEv).filter(f => /^decision_history|^decision_state|^offline_decisions/.test(f));
	assert.deepStrictEqual(extra, [], 'the decision ledger leaked into the real evidence tree');
});

// 16. A CSV inner-namespace name cannot silently become an outer-namespace semantic confirmation,
//     and neither can a claim whose own name is a Room-surface member.
testCase('CSV inner-namespace names cannot become outer semantic confirmations', () => {
	const R = require(path.join(TOOLS, 'promotion_review.js'));
	assert.ok(R.INNER_NAMESPACE.test('eRoom_CORUN_MODE_TRIGGER_BOMB_MOTION_EVENT_ACK'),
		'the guard needs to recognise Room-surface names');
	assert.ok(R.INNER_NAMESPACE.test('RM_ROOM_ENTER_ACK'));
	assert.ok(!R.INNER_NAMESPACE.test('eServer_GET_AVATAR_REQ'));
	const OUTER_NAME = 'eServer_CHALLENGE_MAP_NPCMATCH_MAP_INFO_ACK';
	const ROOM_NAME = 'eRoom_CORUN_MODE_TRIGGER_BOMB_MOTION_EVENT_ACK';
	const claim = {
		direction: 'S->C', raw: 160, logical: 1428, server_name: OUTER_NAME,
		client_name: OUTER_NAME, claim_source: 'manifest_backlog',
	};
	const numeric = {
		class: 'CAPTURE_CONFIRMED', body_completeness: 'complete_bodies_present',
		namespace_basises: 'outer', mapping_exercised_matches: () => true, refs: ['r2'],
		logicals: ['1428'], support: '3',
	};
	const ctx = () => ({
		csvNames: new Map([[160, { name: ROOM_NAME, evidence: 'CSV_UNIQUE', candidates: '' }]]),
		enumByName: new Map([[OUTER_NAME, 1428]]),
		enumByValue: new Map([[1428, [OUTER_NAME]]]),
		dispatchCases: new Set(),
		emitters: new Map([[OUTER_NAME, ['x.cs:1']]]),
		numericByWire: new Map([['S->C\t160', numeric]]),
		registerByWire: new Map(),
		collisionsByKey: new Map(),
	});
	// (a) the capture says the number is right, and the only name the client spec has at that wire
	//     belongs to the Room surface — which is not evidence about the outer protocol.
	const v = R.reviewClaim(claim, ctx());
	assert.notStrictEqual(v.semantic_class, 'CAPTURE_CONFIRMED',
		'an inner-namespace name must not confirm an outer pairing');
	assert.strictEqual(v.csv_name_at_raw, ROOM_NAME, 'the foreign name is shown, not hidden');
	assert.ok(/csv_name_from_inner_namespace/.test(v.notes), v.notes);
	assert.strictEqual(v.promotion_allowed, 'no');
	assert.ok(/Room-surface name/.test(v.blocked_because), v.blocked_because);
	assert.strictEqual(v.name_namespace_basis, 'OuterName',
		'the claim itself is named in the outer protocol; the foreign name is the CSV side');
	assert.ok(/belongs to the outer protocol/.test(v.missing_promotion_requirements),
		v.missing_promotion_requirements);
	// (b) the same claim with an outer name at that wire does confirm, so (a) is the namespace
	//     guard and not a blanket block.
	const ctx2 = ctx();
	ctx2.csvNames = new Map([[160, { name: OUTER_NAME, evidence: 'CSV_UNIQUE', candidates: '' }]]);
	const v2 = R.reviewClaim(claim, ctx2);
	assert.strictEqual(v2.semantic_class, 'CAPTURE_CONFIRMED',
		'blocked by: ' + v2.blocked_because);
	assert.strictEqual(v2.name_namespace_basis, 'OuterName');
	assert.strictEqual(v2.promotion_allowed, 'yes', v2.blocked_because);
	// (c) a claim whose own name is a Room-surface member is not an outer-protocol mapping either,
	//     whatever the capture at that wire says.
	const innerClaim = {
		direction: 'S->C', raw: 160, logical: 1428, server_name: ROOM_NAME,
		client_name: ROOM_NAME, claim_source: 'manifest_backlog',
	};
	const ctx3 = ctx();
	ctx3.enumByName = new Map([[ROOM_NAME, 1428]]);
	ctx3.emitters = new Map([[ROOM_NAME, ['x.cs:1']]]);
	const v3 = R.reviewClaim(innerClaim, ctx3);
	assert.strictEqual(v3.name_namespace_basis, 'RoomSurfaceName');
	assert.notStrictEqual(v3.semantic_class, 'CAPTURE_CONFIRMED');
	assert.strictEqual(v3.promotion_allowed, 'no');
	assert.ok(/claimed name is itself a Room-surface name/.test(v3.blocked_because), v3.blocked_because);
	assert.ok(/claimed_name_from_inner_namespace/.test(v3.notes), v3.notes);
	// real corpus: every Room-surface-named claim keeps its blocking reason
	const roomClaims = SHIPPED_REVIEW.filter(r => r.name_namespace_basis === 'RoomSurfaceName');
	assert.ok(roomClaims.length >= 18, 'expected the 18 known Room-surface claims, got ' + roomClaims.length);
	assert.ok(roomClaims.every(r => r.promotion_allowed !== 'yes'),
		'a Room-surface name promoted into the outer protocol');
	assert.ok(roomClaims.every(r => /Room-surface name/.test(r.blocked_because)),
		roomClaims.filter(r => !/Room-surface name/.test(r.blocked_because)).map(r => r.blocked_because).join(' | '));
	// The name test is the tool's own anchored INNER_NAMESPACE, not a substring scan. The `/eRoom_|RM_/`
	// this line used to carry had never been exercised against a promoted row while the corpus was
	// dormant, and it matches "FARM_" and "MYROOM_" as inner names — it would have failed the armed
	// corpus on two legitimate outer rows (eServer_FISHING_FARM_MASTER_REWARD_REQ, eServer_FARM_ACK).
	// The population it guards is unchanged: 0 inner-named rows are promoted.
	assert.ok(!SHIPPED_REVIEW.some(r => r.promotion_allowed === 'yes'
		&& (r.name_namespace_basis === 'RoomSurfaceName'
			|| ['server_name', 'client_name', 'csv_name_at_raw'].some(k => R.INNER_NAMESPACE.test(r[k] || '')))),
		'an inner-namespace mapping was allowed as an outer promotion');
	// And the same conclusion through the basis column, which is what the review actually decides on:
	// every promotion the armed corpus now earns is claimed in the outer protocol's own names.
	assert.deepStrictEqual(SHIPPED_REVIEW.filter(r => r.promotion_allowed === 'yes'
		&& r.name_namespace_basis !== 'OuterName')
		.map(r => `${r.direction} ${r.raw_wire_opcode}->${r.logical_opcode} ${r.server_name} [${r.name_namespace_basis}]`), [],
		'a promotion was allowed for a claim not named in the outer protocol');
});

// ---------------------------------------------------------------- summary

const drifted = GUARDED.filter((e, i) => sha1File(e.abs) !== GUARDED_START[i]).map(e => e.rel);
try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* leave for inspection */ }
if (drifted.length) console.log('WARNING: forbidden files changed during the suite: ' + drifted.join(', '));
const failed = results.filter(r => r[0] === 'FAIL').length;
console.log('\n' + (results.length - failed) + '/' + results.length + ' increment-8 regression cases passed');
if (failed) {
	console.log('failing cases:');
	results.filter(r => r[0] === 'FAIL').forEach(r => console.log('  ' + r[1]));
	process.exitCode = 1;
}
