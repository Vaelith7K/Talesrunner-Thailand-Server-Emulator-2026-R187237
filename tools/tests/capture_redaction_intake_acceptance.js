// Task 12 Increment 9J — offline intake acceptance for the v4 redaction state.
//
// 9J changed what the instrument writes (a `redacted` column and a withheld body) and the intake has
// to keep up without losing the distinction that matters: a withheld body, an empty body, a body the
// source schema has no column for, and a body that was recorded are four different facts. Merging any
// pair of them would either understate the evidence or, worse, let a packet the policy refused to
// record still look "fully captured" to the classifier.
//
// The second half of this suite is the intake's own H-5 finding. Before 9J it copied the hex text and
// a SHA-1 of every captured body into reports/Task12/evidence/capture_records.json, a tracked file —
// so the login-path rows already in the retained corpus had their credential payload republished into
// the repository, together with a digest low-entropy enough to confirm a guessed password. Those
// fields are gone now, and the synthetic fixtures below are built so that a regression which puts
// them back is visible as a leak, not as a passing test.
//
// Everything runs in os.tmpdir() against synthetic rows. Nothing here reads or writes
// bin/Logs/Agent, and the published artifacts are re-hashed at the end to prove it.
//
// Usage: node tools/tests/capture_redaction_intake_acceptance.js
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const TOOL = process.env.CAPTURE_INTAKE_TOOL
	? path.resolve(process.env.CAPTURE_INTAKE_TOOL)
	: path.join(ROOT, 'tools', 'capture_intake.js');
const EVIDENCE = path.join(ROOT, 'reports', 'Task12', 'evidence');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'trth12j9j-intake-'));
const sha1File = f => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
const EVIDENCE_BEFORE = fs.existsSync(EVIDENCE)
	? fs.readdirSync(EVIDENCE).sort().map(f => f + '=' + sha1File(path.join(EVIDENCE, f)))
	: [];

const DUMP_V1 = ['time', 'dir', 'phase', 'wire', 'server', 'name', 'len', 'ip', 'flag', 'inner', 'hex'];
const DUMP_V2 = ['time', 'dir', 'phase', 'raw_opcode', 'raw_name', 'raw_name_evidence', 'logical_opcode',
	'logical_name', 'logical_name_evidence', 'mapping_applied', 'scope', 'pkt_len', 'cap_len',
	'truncated', 'flag', 'ip', 'inner_raw_unresolved', 'hex'];
const DUMP_V3 = DUMP_V2.concat(['timestamp_utc', 'connection_id']);
const DUMP_V4 = DUMP_V3.concat(['redacted']);
const SEEN_V2 = ['first', 'dir', 'raw_opcode', 'raw_name', 'raw_name_evidence', 'logical_opcode',
	'logical_name', 'logical_name_evidence', 'mapping_applied', 'pkt_len', 'flag'];
const SEEN_V3 = SEEN_V2.concat(['timestamp_utc', 'connection_id']);
const SEEN_V4 = SEEN_V3.concat(['redacted']);

const OUTER = 'AgentServer/OuterGameProtocol';

// Synthetic-only values. They are never real payload or a real account, and every case scans all six
// outputs for them: a leak of either one into a tracked-shaped artifact is a test failure.
const SECRET_HEX = '50-41-53-53-57-30-52-44';
const SECRET_SHA1 = crypto.createHash('sha1').update(SECRET_HEX.replace(/-/g, ' ').toUpperCase()).digest('hex');
const SECRET_ACCOUNT = 'syntheticacct-ZZ9J-MUST-NOT-LEAK';

function dumpRow(cols, o) {
	const r = {
		time: o.time || '05:00:01.100',
		dir: o.dir || 'C->S',
		phase: o.phase || 'login',
		raw_opcode: String(o.raw === undefined ? 1800 : o.raw),
		raw_name: o.raw_name || 'eServer_GET_AVATAR_REQ',
		raw_name_evidence: o.raw_ev || 'csv+enum',
		logical_opcode: String(o.logical === undefined ? 1203 : o.logical),
		logical_name: o.logical_name || 'eServer_GET_AVATAR_REQ',
		logical_name_evidence: o.logical_ev || 'enum',
		mapping_applied: o.map === undefined ? 'yes' : o.map,
		scope: o.scope || OUTER,
		pkt_len: String(o.pkt === undefined ? 4 : o.pkt),
		cap_len: String(o.cap === undefined ? (o.pkt === undefined ? 4 : o.pkt) : o.cap),
		truncated: o.trunc === undefined ? 'no' : o.trunc,
		flag: o.flag || '',
		ip: o.ip || '127.0.0.1',
		inner_raw_unresolved: String(o.inner === undefined ? 1 : o.inner),
		hex: o.hex === undefined ? '08-07-01-40' : o.hex,
		timestamp_utc: o.ts === undefined ? '2026-11-09T05:00:01.100Z' : o.ts,
		connection_id: o.conn === undefined ? 'ab12cd34-000001' : o.conn,
		redacted: o.redacted === undefined ? 'no' : o.redacted,
	};
	if (cols === DUMP_V1) {
		return [r.time, r.dir, r.phase, r.raw_opcode, r.logical_opcode, r.raw_name, r.pkt_len, r.ip,
			r.flag, r.inner_raw_unresolved, r.hex].join('\t');
	}
	return cols.map(c => r[c]).join('\t');
}

function seenRow(cols, o) {
	const r = {
		first: o.first || o.time || '05:00:01.100',
		dir: o.dir || 'C->S',
		raw_opcode: String(o.raw === undefined ? 1800 : o.raw),
		raw_name: o.raw_name || 'eServer_GET_AVATAR_REQ',
		raw_name_evidence: o.raw_ev || 'csv+enum',
		logical_opcode: String(o.logical === undefined ? 1203 : o.logical),
		logical_name: o.logical_name || 'eServer_GET_AVATAR_REQ',
		logical_name_evidence: o.logical_ev || 'enum',
		mapping_applied: o.map === undefined ? 'yes' : o.map,
		pkt_len: String(o.pkt === undefined ? 4 : o.pkt),
		flag: o.flag || '',
		timestamp_utc: o.ts === undefined ? '2026-11-09T05:00:01.100Z' : o.ts,
		connection_id: o.conn === undefined ? 'ab12cd34-000001' : o.conn,
		redacted: o.redacted === undefined ? 'yes' : o.redacted,
	};
	return cols.map(c => r[c]).join('\t');
}

const table = (cols, rows) => cols.join('\t') + '\r\n' + rows.join('\r\n') + '\r\n';

// One session window per run, so a dump row is dated exactly once and the case stays deterministic.
function sessionFiles(dir, extraInterceptRows) {
	const intercept = [
		'',
		'===== intercept 2026-11-09 05:00:01 =====',
	].concat(extraInterceptRows || []).join('\r\n') + '\r\n';
	fs.mkdirSync(path.join(dir, 'Info'), { recursive: true });
	fs.writeFileSync(path.join(dir, 'intercept.txt'), intercept, 'utf8');
	fs.writeFileSync(path.join(dir, 'Info', '20261109_045950_Agent.log'), [
		'2026-11-09 04:59:50.110 +07:00 [INF] ProtocolDebug=true',
		'2026-11-09 04:59:50.120 +07:00 [INF] ClientProfileId=R187237 EnableRxTranslation=False EnableTxTranslation=False',
		// The pre-9J writer printed the account in the clear here. The fixture uses the unmistakable
		// synthetic value so any copy of it into an output is a failure this suite can name.
		`2026-11-09 05:00:01.150 +07:00 [INF] Client protocol version userid:${SECRET_ACCOUNT} ver:2498`,
	].join('\r\n') + '\r\n', 'utf8');
}

let caseNo = 0;
function runCase(name, files) {
	const dir = path.join(TMP, 'case' + (++caseNo) + '_' + name);
	fs.mkdirSync(dir, { recursive: true });
	sessionFiles(dir, files.interceptRows);
	const out = path.join(dir, 'out');
	const args = ['--out', out];
	for (const key of ['dump', 'seen', 'intercept']) {
		if (!files[key]) continue;
		const target = path.join(dir, key + '.txt');
		fs.writeFileSync(target, files[key], 'utf8');
		args.push('--' + key, target);
	}
	if (!files.intercept) args.push('--intercept', path.join(dir, 'intercept.txt'));
	args.push('--agentlog', path.join(dir, 'Info'));
	const stdout = execFileSync(process.execPath, [TOOL].concat(args), { cwd: ROOT, encoding: 'utf8' });
	const read = f => JSON.parse(fs.readFileSync(path.join(out, f), 'utf8'));
	const tsv = f => {
		const lines = fs.readFileSync(path.join(out, f), 'utf8').split('\r\n').filter(l => l !== '');
		const head = lines[0].split('\t');
		return { head, rows: lines.slice(1).map(l => {
			const cells = l.split('\t');
			const o = {};
			head.forEach((h, i) => { o[h] = cells[i]; });
			return o;
		}) };
	};
	const obs = tsv('opcode_observations.tsv');
	const records = read('capture_records.json').records;
	const rawOutputs = {};
	for (const f of fs.readdirSync(out)) rawOutputs[f] = fs.readFileSync(path.join(out, f), 'utf8');
	return {
		dir,
		manifest: read('intake_manifest.json'),
		records,
		recordsJsonTop: read('capture_records.json'),
		rejected: tsv('rejected_rows.tsv').rows,
		observations: obs,
		obsOf: (dirn, wire) => obs.rows.find(o => o.direction === dirn && o.wire_raw === String(wire)),
		recOf: (kind, wire) => records.find(x => x.source_kind === kind && x.wire_raw === wire),
		recordsTsv: tsv('capture_records.tsv'),
		sessions: read('sessions.json'),
		outFiles: fs.readdirSync(out).sort(),
		rawOutputs,
		stdout,
	};
}

const cases = [];
const check = (name, fn) => {
	try { fn(); cases.push(['PASS', name]); }
	catch (e) { cases.push(['FAIL', name + ' -> ' + e.message]); }
};

// ---------------------------------------------------------------------------------------------
// 1. A v4 pair with one withheld login body and one recorded non-sensitive body.
// ---------------------------------------------------------------------------------------------
const v4case = runCase('v4_mixed', {
	dump: table(DUMP_V4, [
		// What the 9J writer produces for a credential frame: metadata intact, cap 0, a word instead
		// of hex, and the explicit state.
		dumpRow(DUMP_V4, { raw: 1, logical: 1, raw_name: 'eServer_LOGIN_CHECK_REQ', logical_name: 'eServer_LOGIN_CHECK_REQ',
			raw_ev: 'enum', logical_ev: 'enum', map: 'no', pkt: 80, cap: 0, trunc: 'yes', inner: '-',
			hex: 'REDACTED', redacted: 'yes', conn: 'ab12cd34-000009' }),
		dumpRow(DUMP_V4, { time: '05:00:01.200', raw: 1800, logical: 1203, hex: SECRET_HEX, pkt: 8, cap: 8,
			trunc: 'no', redacted: 'no', conn: 'ab12cd34-000010',
			ts: '2026-11-09T05:00:01.200Z' }),
	]),
	seen: table(SEEN_V4, [
		seenRow(SEEN_V4, { raw: 1, logical: 1, redacted: 'yes', conn: 'ab12cd34-000009' }),
	]),
});

check('the v4 header is detected as v4, not read as v3', () => {
	const m = v4case.manifest.schema_detection;
	const dump = Object.keys(m).find(k => k.endsWith('dump.txt'));
	assert.strictEqual(m[dump].schema, 'dump-v4', dump + ' -> ' + JSON.stringify(m[dump]));
	const seen = Object.keys(m).find(k => k.endsWith('seen.txt'));
	assert.strictEqual(m[seen].schema, 'seen-v4');
});

check('a v4 row reads its explicit redaction state', () => {
	const rec = v4case.recOf('protocol_dump', 1);
	assert.strictEqual(rec.redacted, 'true', JSON.stringify(rec.redacted));
	assert.strictEqual(rec.body_status, 'redacted', 'body_status=' + rec.body_status);
});

check('the withheld body records no bytes and no digest', () => {
	const rec = v4case.recOf('protocol_dump', 1);
	assert.strictEqual(rec.hex_bytes, 0);
	assert.strictEqual(rec.hex_sha1, undefined, 'no digest field survives at all');
	assert.strictEqual(rec.hex_text, undefined, 'no payload text survives at all');
});

check('the non-sensitive v4 row keeps its body and says redacted=no', () => {
	const rec = v4case.recOf('protocol_dump', 1800);
	assert.strictEqual(rec.redacted, 'false');
	assert.strictEqual(rec.body_status, 'present');
	assert.strictEqual(rec.hex_bytes, 8, 'the recorded body is still measured');
});

check('a clean v4 pair has no metadata issue in either row', () => {
	for (const rec of v4case.records.filter(r => r.source_kind === 'protocol_dump')) {
		assert.deepStrictEqual(rec.metadata_issues, [], JSON.stringify(rec.metadata_issues));
		assert.strictEqual(rec.metadata_status, 'consistent');
	}
});

check('redaction leaves the rest of the metadata intact', () => {
	const rec = v4case.recOf('protocol_dump', 1);
	assert.strictEqual(rec.direction, 'C->S');
	assert.strictEqual(rec.phase, 'login');
	assert.strictEqual(rec.pkt_len, 80, 'the frame length is still recorded');
	assert.strictEqual(rec.cap_len, 0);
	assert.strictEqual(rec.truncated, 'true', 'truncated=yes is what the writer states');
	assert.strictEqual(rec.mapping_applied, 'false', 'the resolver decision is untouched by redaction');
	assert.strictEqual(rec.timestamp_utc, '2026-11-09T05:00:01.100Z');
	assert.strictEqual(rec.connection_id, 'ab12cd34-000009');
	assert.strictEqual(rec.provenance_status, 'recorded');
});

check('a withheld body is not a truncation vote', () => {
	const o = v4case.obsOf('C->S', 1);
	assert.strictEqual(o.body_rows_redacted, '1');
	assert.strictEqual(o.body_rows_present, '0');
	assert.strictEqual(o.trunc_true, '0', 'refusing to look is not "the payload is partly known"');
	assert.strictEqual(o.trunc_unknown, '0');
	assert.strictEqual(o.distinct_body_sha1, '0');
	assert.strictEqual(o.body_completeness, 'all_captured_bodies_redacted', o.body_completeness);
	assert.strictEqual(o.redacted_states, 'true');
});

check('a recorded body still reads as complete next to a redacted one', () => {
	const o = v4case.obsOf('C->S', 1800);
	assert.strictEqual(o.body_rows_present, '1');
	assert.strictEqual(o.body_rows_redacted, '0');
	assert.strictEqual(o.body_completeness, 'complete_bodies_present');
	assert.strictEqual(o.redacted_states, 'false');
});

check('a seen row reports its state without inventing a body', () => {
	const rec = v4case.recOf('opcodes_seen', 1);
	assert.strictEqual(rec.redacted, 'true');
	assert.strictEqual(rec.body_status, 'not_recorded', 'the seen file has no body column in any schema');
	assert.ok(rec.limitations.includes('seen_file_has_no_body_column'));
	assert.deepStrictEqual(rec.metadata_issues, [],
		'the marker check must not demand a REDACTED token from a source that has no hex column');
});

// ---------------------------------------------------------------------------------------------
// 2. Contradictions are reported, never repaired.
// ---------------------------------------------------------------------------------------------
const bad = runCase('v4_contradictions', {
	dump: table(DUMP_V4, [
		dumpRow(DUMP_V4, { time: '05:00:01.101', raw: 2, logical: 2, cap: 8, hex: 'REDACTED', redacted: 'yes',
			raw_name: 'eServer_LOGIN_OK_ACK', logical_name: 'eServer_LOGIN_OK_ACK', conn: 'ab12cd34-000101' }),
		dumpRow(DUMP_V4, { time: '05:00:01.102', raw: 3, logical: 3, hex: SECRET_HEX, cap: 8, redacted: 'yes',
			raw_name: 'eServer_LOGIN_NACK', logical_name: 'eServer_LOGIN_NACK', conn: 'ab12cd34-000102' }),
		dumpRow(DUMP_V4, { time: '05:00:01.103', raw: 4, logical: 4, hex: 'REDACTED', cap: 0, redacted: 'no',
			raw_name: 'eServer_LOGIN_TIMEOUT', logical_name: 'eServer_LOGIN_TIMEOUT', conn: 'ab12cd34-000103' }),
		dumpRow(DUMP_V4, { time: '05:00:01.104', raw: 5, logical: 5, hex: '', cap: 0, redacted: '',
			raw_name: 'eServer_PONG', logical_name: 'eServer_PONG', conn: 'ab12cd34-000104' }),
		dumpRow(DUMP_V4, { time: '05:00:01.105', raw: 6, logical: 6, hex: '', cap: 0, redacted: 'unknown',
			raw_name: 'eServer_PONG', logical_name: 'eServer_PONG', conn: 'ab12cd34-000105' }),
		dumpRow(DUMP_V4, { time: '05:00:01.106', raw: 7, logical: 7, hex: 'REDACTED', cap: 0, redacted: 'yes',
			inner: 3426, raw_name: 'eServer_PONG', logical_name: 'eServer_PONG', conn: 'ab12cd34-000106' }),
	]),
});

const issuesOf = wire => {
	const rec = bad.recOf('protocol_dump', wire);
	assert.ok(rec, 'row for wire ' + wire + ' is missing');
	return rec.metadata_issues;
};

check('every contradictory row is still kept', () => {
	assert.strictEqual(bad.records.filter(r => r.source_kind === 'protocol_dump').length, 6);
});

check('redacted=yes with a non-zero capture length is flagged', () => {
	assert.ok(issuesOf(2).includes('redacted_row_records_cap_len'), JSON.stringify(issuesOf(2)));
});

check('redacted=yes that still carries bytes is flagged twice', () => {
	const list = issuesOf(3);
	assert.ok(list.includes('redacted_row_records_hex'), JSON.stringify(list));
	assert.ok(list.includes('redacted_row_without_redaction_marker'), JSON.stringify(list));
});

check('a REDACTED token without redacted=yes is flagged', () => {
	assert.ok(issuesOf(4).includes('redaction_marker_without_redacted_state'), JSON.stringify(issuesOf(4)));
});

check('an empty redacted cell under a v4 header is flagged as missing', () => {
	assert.ok(issuesOf(5).includes('redacted_state_missing_v4'), JSON.stringify(issuesOf(5)));
});

check('a not-recorded token is a different finding from an empty cell', () => {
	const list = issuesOf(6);
	assert.ok(list.includes('redacted_state_not_recorded'), JSON.stringify(list));
	assert.ok(!list.includes('redacted_state_missing_v4'), 'the two states must not collapse');
});

check('a withheld frame that still leaks its inner bytes is flagged', () => {
	assert.ok(issuesOf(7).includes('redacted_row_leaks_inner_bytes'), JSON.stringify(issuesOf(7)));
});

check('contradictions are reported without rewriting the row', () => {
	const rec = bad.recOf('protocol_dump', 3);
	assert.strictEqual(rec.hex_bytes, SECRET_HEX.split('-').length, 'the intake must not zero a leaked body, it must name it');
	assert.strictEqual(rec.cap_len, 8);
	assert.strictEqual(rec.metadata_status, 'inconsistent');
});

check('the contradiction tally reaches the manifest', () => {
	const codes = bad.manifest.coverage.metadata_issue_codes;
	for (const c of ['redacted_row_records_cap_len', 'redacted_row_records_hex',
		'redacted_row_without_redaction_marker', 'redaction_marker_without_redacted_state',
		'redacted_state_missing_v4', 'redacted_state_not_recorded', 'redacted_row_leaks_inner_bytes']) {
		assert.ok(codes[c], c + ' missing from ' + JSON.stringify(codes));
	}
});

// ---------------------------------------------------------------------------------------------
// 3. Pre-v4 artifacts gain nothing.
// ---------------------------------------------------------------------------------------------
const v3case = runCase('v3_unchanged', {
	dump: table(DUMP_V3, [
		dumpRow(DUMP_V3, { raw: 1, logical: 1, raw_name: 'eServer_LOGIN_CHECK_REQ', logical_name: 'eServer_LOGIN_CHECK_REQ',
			pkt: 8, cap: 8, hex: SECRET_HEX, conn: 'ab12cd34-000201' }),
	]),
	seen: table(SEEN_V3, [seenRow(SEEN_V3, { raw: 1800, logical: 1203, conn: 'ab12cd34-000202' })]),
});

check('a v3 row has no redaction state and no complaint about it', () => {
	const rec = v3case.recOf('protocol_dump', 1);
	assert.strictEqual(rec.redacted, null, JSON.stringify(rec.redacted));
	assert.deepStrictEqual(rec.metadata_issues, []);
});

check('pre-v4 rows gain no limitation from 9J', () => {
	for (const rec of v3case.records.filter(r => r.source_kind === 'protocol_dump')) {
		assert.ok(!rec.limitations.some(l => /redact/i.test(l)), JSON.stringify(rec.limitations));
	}
});

check('the pre-v4 body evidence class is unchanged', () => {
	const rec = v3case.recOf('protocol_dump', 1);
	assert.strictEqual(rec.body_status, 'present', 'a v3 login row is what it recorded, not "redacted"');
	const o = v3case.obsOf('C->S', 1);
	assert.strictEqual(o.body_rows_redacted, '0');
	assert.strictEqual(o.redacted_states, '');
	assert.strictEqual(o.body_completeness, 'complete_bodies_present');
});

const v2case = runCase('v2_unchanged', {
	dump: table(DUMP_V2, [dumpRow(DUMP_V2, { raw: 17, logical: 17, hex: SECRET_HEX, pkt: 8, cap: 8,
		raw_name: 'eServer_SESSION_KEY_EXCHANGE', logical_name: 'eServer_SESSION_KEY_EXCHANGE' })]),
});

check('v2 is read with the same fields and no new state', () => {
	const rec = v2case.recOf('protocol_dump', 17);
	assert.strictEqual(rec.redacted, null);
	assert.strictEqual(rec.provenance_status, 'not_recorded');
	assert.deepStrictEqual(rec.metadata_issues, []);
});

const v1case = runCase('v1_unchanged', {
	dump: table(DUMP_V1, [dumpRow(DUMP_V1, { raw: 1800, logical: 1800, hex: SECRET_HEX, pkt: 8 })]),
});

check('v1 keeps its legacy limitations and nothing about redaction', () => {
	const rec = v1case.recOf('protocol_dump', 1800);
	assert.strictEqual(rec.redacted, null);
	assert.ok(rec.limitations.includes('v1_single_name_column_basis_unattributed'));
	assert.ok(rec.limitations.includes('v1_no_cap_len_column'));
	assert.ok(!rec.limitations.some(l => /redact/i.test(l)), JSON.stringify(rec.limitations));
});

// ---------------------------------------------------------------------------------------------
// 4. intercept.txt v4.
// ---------------------------------------------------------------------------------------------
const intCase = runCase('intercept_v4', {
	dump: table(DUMP_V4, []),
	interceptRows: [
		'05:00:01.100  C->S  TCP  raw=1 (0x1)  logical=1 (0x1)  map=no  scope=' + OUTER
			+ '  eServer_LOGIN_CHECK_REQ[enum]  eServer_LOGIN_CHECK_REQ[enum]  pkt=80  cap=0  trunc=yes  redacted=yes  ip=127.0.0.1',
		'             inner_raw_unresolved=-',
		'             REDACTED',
		'05:00:01.200  C->S  TCP  raw=1800 (0x708)  logical=1203 (0x4B3)  map=yes  scope=' + OUTER
			+ '  eServer_GET_AVATAR_REQ[csv+enum]  eServer_GET_AVATAR_REQ[enum]  pkt=8  cap=8  trunc=no  redacted=no  ip=127.0.0.1',
		'             inner_raw_unresolved=1',
		'             ' + SECRET_HEX,
		'05:00:01.300  C->S  TCP  raw=9 (0x9)  logical=9 (0x9)  map=no  scope=' + OUTER
			+ '  eServer_NOTIFY_MY_UDP_ACK[csv]  eServer_NOTIFY_MY_UDP_ACK[enum]  pkt=4  cap=4  trunc=no',
		'             inner_raw_unresolved=0',
		'             09-00-00-00',
	],
});

check('an intercept v4 line is labelled as the contract it follows', () => {
	const rec = intCase.recOf('intercept', 1);
	assert.strictEqual(rec.schema, 'intercept-v4', rec.schema);
	assert.strictEqual(rec.redacted, 'true');
	assert.strictEqual(rec.body_status, 'redacted');
	assert.strictEqual(rec.truncated, 'true');
});

check('an intercept row with a recorded body under the same header still reads as recorded', () => {
	const rec = intCase.recOf('intercept', 1800);
	assert.strictEqual(rec.schema, 'intercept-v4');
	assert.strictEqual(rec.redacted, 'false');
	assert.strictEqual(rec.body_status, 'present');
	assert.strictEqual(rec.hex_bytes, 8);
});

check('a pre-9J intercept line keeps its own schema label and no state', () => {
	const rec = intCase.recOf('intercept', 9);
	assert.strictEqual(rec.schema, 'intercept-v2', rec.schema);
	assert.strictEqual(rec.redacted, null);
	assert.strictEqual(rec.body_status, 'present', 'the body line is still read for a v2 row');
});

check('the withheld intercept row is not called a missing body line', () => {
	const rec = intCase.recOf('intercept', 1);
	assert.ok(!rec.limitations.includes('no_body_line_present'), JSON.stringify(rec.limitations));
});

// ---------------------------------------------------------------------------------------------
// 5. Nothing sensitive is reproduced in any output.
// ---------------------------------------------------------------------------------------------
check('no output carries the account name', () => {
	for (const [file, text] of Object.entries(v4case.rawOutputs)) {
		assert.ok(!text.includes(SECRET_ACCOUNT), file + ' contains the account name');
	}
	for (const [file, text] of Object.entries(intCase.rawOutputs)) {
		assert.ok(!text.includes(SECRET_ACCOUNT), file + ' contains the account name');
	}
});

check('the inventory replaces the account with a constant token', () => {
	const versions = v4case.sessions.server_processes[0].client_protocol_versions;
	assert.strictEqual(versions.length, 1);
	assert.strictEqual(versions[0].userid, '<redacted>', versions[0].userid);
	assert.strictEqual(versions[0].client_ver, '2498', 'the version fact the line is collected for survives');
});

check('no output carries the payload text or its digest', () => {
	for (const c of [v4case, bad, v3case]) {
		for (const [file, text] of Object.entries(c.rawOutputs)) {
			assert.ok(!text.includes(SECRET_HEX), file + ' reproduces the payload text');
			assert.ok(!text.toUpperCase().includes(SECRET_SHA1.toUpperCase()), file + ' reproduces the body digest');
		}
	}
});

check('the withheld row of a pre-v4 corpus row publishes no body either', () => {
	const rec = v3case.recOf('protocol_dump', 1);
	assert.strictEqual(rec.hex_text, undefined);
	assert.strictEqual(rec.hex_sha1, undefined);
	assert.strictEqual(rec.hex_bytes, 8, 'the measurement stays, the content does not');
});

check('capture_records.json states what it withholds', () => {
	assert.strictEqual(v4case.recordsJsonTop.body_payload_withheld, true);
	assert.ok(/hex text/i.test(v4case.recordsJsonTop.body_payload_note));
});

const malformed = runCase('rejected_line_with_body', {
	dump: table(DUMP_V4, [
		// right columns, wrong width: the row is rejected, and its tail is the payload.
		dumpRow(DUMP_V4, { raw: 1, logical: 1, hex: SECRET_HEX, redacted: 'no' }) + '\textra',
	]),
});

check('a rejected row is retained without its payload text', () => {
	const rej = malformed.rejected.find(r => r.reason.startsWith('column_count_'));
	assert.ok(rej, 'the over-wide row was not rejected: ' + JSON.stringify(malformed.rejected));
	assert.ok(!rej.raw.includes(SECRET_HEX), 'the ledger copied the payload: ' + rej.raw);
	assert.ok(rej.raw.includes('[body-withheld-by-intake]'), rej.raw);
	assert.strictEqual(rej.disposition, 'retained_not_discarded');
});

// ---------------------------------------------------------------------------------------------
// 6. Manifest and contract.
// ---------------------------------------------------------------------------------------------
check('the manifest counts the redaction states', () => {
	const c = v4case.manifest.counts;
	assert.strictEqual(c.records_with_explicit_redacted_state, 3);
	assert.strictEqual(c.records_redacted_yes, 2);
	assert.strictEqual(c.records_with_withheld_body, 1);
	assert.strictEqual(v4case.manifest.coverage.records_by_redacted_state.true, 2);
	assert.strictEqual(v4case.manifest.coverage.records_by_redacted_state.false, 1);
});

check('the contract block states the 9J rules', () => {
	const k = v4case.manifest.contract;
	assert.strictEqual(k.redacted_body_is_a_fourth_state_not_absent_or_not_recorded, true);
	assert.strictEqual(k.redacted_rows_never_satisfy_body_completeness, true);
	assert.strictEqual(k.redaction_state_is_read_never_inferred, 'pre_v4_rows_leave_redacted_empty');
	assert.strictEqual(k.no_sensitive_payload_is_reproduced_by_the_intake, true);
	assert.strictEqual(k.body_payload_text_and_digest_are_not_published, true);
});

check('record columns append the state and keep every earlier index', () => {
	const head = v4case.recordsTsv.head;
	assert.strictEqual(head[head.length - 1], 'redacted');
	assert.ok(!head.includes('hex_sha1'), 'the digest column is gone, not blank');
	assert.ok(!head.includes('hex_text'), 'the payload column is gone, not blank');
	assert.ok(head.includes('hex_bytes'));
	const published = fs.readFileSync(path.join(EVIDENCE, 'capture_records.tsv'), 'utf8').split('\r\n')[0].split('\t');
	// The tracked artifacts are republished by the intake, so this is exact equality, not a
	// before/after-tolerant comparison: hex_sha1 is gone from the published tree, `redacted` is the
	// appended state, and no other column has moved.
	assert.ok(!published.includes('hex_sha1'), 'the published record columns carry no body digest');
	assert.deepStrictEqual(head, published,
		'the intake must publish exactly the columns the tracked artifacts carry: 9J drops hex_sha1 '
		+ 'and appends redacted; no other column may move or change');
	const obsHead = v4case.observations.head;
	const publishedObs = fs.readFileSync(path.join(EVIDENCE, 'opcode_observations.tsv'), 'utf8').split('\r\n')[0].split('\t');
	assert.ok(obsHead.length >= publishedObs.length);
	assert.deepStrictEqual(obsHead.slice(0, publishedObs.length), publishedObs,
		'the classifier reads these by index: every published column must keep its position');
	assert.strictEqual(obsHead[obsHead.length - 2], 'body_rows_redacted');
	assert.strictEqual(obsHead[obsHead.length - 1], 'redacted_states');
});

// ---------------------------------------------------------------------------------------------
// 7. Read-only behaviour and the published artifacts.
// ---------------------------------------------------------------------------------------------
check('every output stays inside the scratch directory', () => {
	for (const c of [v4case, bad, v3case, intCase, malformed]) {
		for (const f of c.outFiles) {
			assert.ok(fs.realpathSync(path.join(c.dir, 'out', f)).startsWith(fs.realpathSync(TMP)), f);
		}
	}
});

// The corpus was published into the repository before 9J, so the tracked artifacts themselves are
// part of the H-5 surface: this is the check that says the republished tree is clean, not merely
// that the tool would now produce a clean one. The one retained hex run is the 4-byte
// GET_AVATAR_REQ body the evidence chain cites as capture proof — a non-sensitive request, quoted
// by three files. Anything beyond that one value is a payload reaching a tracked artifact.
check('the tracked evidence tree carries no credential payload, digest or account name', () => {
	const files = fs.readdirSync(EVIDENCE).sort();
	const leaks = [];
	for (const f of files) {
		const text = fs.readFileSync(path.join(EVIDENCE, f), 'utf8');
		for (const run of text.match(/\b[0-9A-Fa-f]{2}(?:-[0-9A-Fa-f]{2}){3,}\b/g) || [])
			if (run.toUpperCase() !== '08-07-01-40') leaks.push(f + ' hex run ' + run);
		if (/"hex_text"\s*:/.test(text)) leaks.push(f + ' publishes hex_text');
		if (/"hex_sha1"\s*:/.test(text) || /\bhex_sha1\b/.test(f.endsWith('.tsv') ? text.split('\n')[0] : ''))
			leaks.push(f + ' publishes hex_sha1');
	}
	assert.deepStrictEqual(leaks, [], leaks.join('; '));
	const users = new Set();
	const walk = n => {
		if (n && typeof n === 'object') {
			for (const [k, v] of Object.entries(n)) {
				if (k === 'userid') users.add(v);
				else walk(v);
			}
		} else if (Array.isArray(n)) n.forEach(walk);
	};
	walk(JSON.parse(fs.readFileSync(path.join(EVIDENCE, 'sessions.json'), 'utf8')));
	assert.ok(users.size > 0, 'the retained corpus really does name accounts in sessions.json');
	assert.deepStrictEqual([...users], ['<redacted>'], [...users].join(','));
});

check('the published evidence artifacts are untouched by this suite', () => {
	const after = fs.existsSync(EVIDENCE)
		? fs.readdirSync(EVIDENCE).sort().map(f => f + '=' + sha1File(path.join(EVIDENCE, f)))
		: [];
	assert.deepStrictEqual(after, EVIDENCE_BEFORE);
});

for (const [status, name] of cases) console.log(status + '  ' + name);
const failed = cases.filter(c => c[0] === 'FAIL').length;
console.log(`\n${cases.length - failed}/${cases.length} increment-9J intake checks passed`);
fs.rmSync(TMP, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
