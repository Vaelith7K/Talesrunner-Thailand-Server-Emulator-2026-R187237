// Task 12 Increment 9I — offline intake acceptance for the v3 provenance columns.
//
// tools/capture_intake.js has to read three schema generations at once: the v1 and v2 artifacts that
// are already committed as evidence, and the v3 files the instrument writes from Increment 9I on.
// The committed corpus is all pre-v3, so nothing in it can exercise the new readers. This suite
// therefore builds synthetic v1/v2/v3 fixtures in os.tmpdir() and asserts on what the intake produces
// — including what it must report but refuse to repair.
//
// Rules this suite exists to pin:
//   - a recorded instant and an inferred date are never merged into one field;
//   - no fake connection_id or timestamp is back-filled onto a v1/v2 row;
//   - mapping_applied is read, never re-derived from raw != logical;
//   - a self-contradictory row is labelled inconsistent and left exactly as recorded.
//
// Nothing here touches reports/Task12/evidence: every run is redirected with --out into the temp
// directory, and the published artifacts are re-hashed afterwards to prove it.
//
// Usage: node tools/tests/capture_provenance_intake_acceptance.js
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
// CAPTURE_INTAKE_TOOL lets the mutation controls aim the same assertions at a deliberately broken
// copy of the intake. The fixtures are always this suite's own; the shipped tool stays the default.
const TOOL = process.env.CAPTURE_INTAKE_TOOL
	? path.resolve(process.env.CAPTURE_INTAKE_TOOL)
	: path.join(ROOT, 'tools', 'capture_intake.js');
const EVIDENCE = path.join(ROOT, 'reports', 'Task12', 'evidence');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'trth12i9i-intake-'));
const sha1File = f => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
const EVIDENCE_BEFORE = fs.existsSync(EVIDENCE)
	? fs.readdirSync(EVIDENCE).sort().map(f => f + '=' + sha1File(path.join(EVIDENCE, f)))
	: [];

const DUMP_V1 = ['time', 'dir', 'phase', 'wire', 'server', 'name', 'len', 'ip', 'flag', 'inner', 'hex'];
const DUMP_V2 = ['time', 'dir', 'phase', 'raw_opcode', 'raw_name', 'raw_name_evidence', 'logical_opcode',
	'logical_name', 'logical_name_evidence', 'mapping_applied', 'scope', 'pkt_len', 'cap_len',
	'truncated', 'flag', 'ip', 'inner_raw_unresolved', 'hex'];
const DUMP_V3 = DUMP_V2.concat(['timestamp_utc', 'connection_id']);
const SEEN_V1 = ['first', 'dir', 'wire', 'server', 'name', 'inner', 'len', 'flag'];
const SEEN_V2 = ['first', 'dir', 'raw_opcode', 'raw_name', 'raw_name_evidence', 'logical_opcode',
	'logical_name', 'logical_name_evidence', 'mapping_applied', 'pkt_len', 'flag'];
const SEEN_V3 = SEEN_V2.concat(['timestamp_utc', 'connection_id']);

const OUTER = 'AgentServer/OuterGameProtocol';

function dumpRow(cols, o) {
	// Defaults follow what the v3 writer actually produces for a complete, unclipped body.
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
	};
	// v1 renames the two numeric columns and has no cap/truncation/mapping columns at all.
	if (cols === DUMP_V1) {
		return [r.time, r.dir, r.phase, r.raw_opcode, r.logical_opcode, r.raw_name, r.pkt_len, r.ip,
			r.flag, r.inner_raw_unresolved, r.hex].join('\t');
	}
	const cells = cols.map(c => r[c]);
	return cells.slice(0, cols.length).join('\t');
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
	};
	if (cols === SEEN_V1) {
		return [r.first, r.dir, r.raw_opcode, r.logical_opcode, r.raw_name, '1', r.pkt_len, r.flag].join('\t');
	}
	return cols.map(c => r[c]).slice(0, cols.length).join('\t');
}

function table(cols, rows) {
	return cols.join('\t') + '\r\n' + rows.join('\r\n') + '\r\n';
}

// Two intercept sessions on one date: a row whose local time is exactly the second marker falls in
// both windows, which is the legacy ambiguity the v3 stamp is meant to remove.
function sessionFiles(dir) {
	const intercept = [
		'',
		'===== intercept 2026-11-09 05:00:01 =====',
		'05:00:01.100  C->S  TCP  raw=1800 (0x708)  logical=1203 (0x4B3)  map=yes  scope=' + OUTER
			+ '  eServer_GET_AVATAR_REQ[csv+enum]  eServer_GET_AVATAR_REQ[enum]  pkt=4  cap=4  trunc=no  ip=127.0.0.1',
		'             inner_raw_unresolved=1',
		'             08-07-01-40',
		'',
		'===== intercept 2026-11-09 05:00:02 =====',
		'05:00:02.000  S->C  TCP  raw=2 (0x2)  logical=2 (0x2)  map=no  scope=' + OUTER
			+ '  eServer_LOGIN_OK_ACK[csv]  eServer_LOGIN_OK_ACK[enum]  pkt=8  cap=8  trunc=no',
		'             inner_raw_unresolved=0',
		'             02-00-00-00-00-00-00-00',
	].join('\r\n') + '\r\n';
	fs.mkdirSync(path.join(dir, 'Info'), { recursive: true });
	fs.writeFileSync(path.join(dir, 'intercept.txt'), intercept, 'utf8');
	fs.writeFileSync(path.join(dir, 'Info', '20261109_045950_Agent.log'), [
		'2026-11-09 04:59:50.100 +07:00 [INF] Loading Settings.ini........Done',
		'2026-11-09 04:59:50.110 +07:00 [INF] ProtocolDebug=true',
		'2026-11-09 04:59:50.120 +07:00 [INF] ClientProfileId=R187237 EnableRxTranslation=False EnableTxTranslation=False',
		'2026-11-09 04:59:50.130 +07:00 [INF] EnableXignCode=false',
		'2026-11-09 04:59:50.140 +07:00 [INF] AgentServer is listening on 127.0.0.1:9153',
		'2026-11-09 05:00:01.150 +07:00 [INF] Client protocol version userid:testuser ver:2498',
	].join('\r\n') + '\r\n', 'utf8');
}

let caseNo = 0;
function runCase(name, files) {
	const dir = path.join(TMP, 'case' + (++caseNo) + '_' + name);
	fs.mkdirSync(dir, { recursive: true });
	sessionFiles(dir);
	const out = path.join(dir, 'out');
	const args = ['--out', out];
	for (const [key, text] of Object.entries(files)) {
		const target = path.join(dir, key);
		fs.writeFileSync(target, text, 'utf8');
		args.push('--' + key, target);
	}
	// The session fixtures are always this case's own: pointing the run at the repo default would
	// silently read the committed pre-v3 corpus instead of the artifact under test.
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
	return {
		dir,
		manifest: read('intake_manifest.json'),
		records: read('capture_records.json').records,
		toolVersion: read('capture_records.json').tool_version,
		rejected: tsv('rejected_rows.tsv').rows,
		rejectedHead: tsv('rejected_rows.tsv').head,
		observations: tsv('opcode_observations.tsv'),
		recordsTsv: tsv('capture_records.tsv'),
		sessions: read('sessions.json'),
		outFiles: fs.readdirSync(out).sort(),
		stdout,
	};
}

const cases = [];
const check = (name, fn) => {
	try { fn(); cases.push(['PASS', name]); }
	catch (e) { cases.push(['FAIL', name + ' -> ' + e.message]); }
};

// ---------------------------------------------------------------------------------------------
// 1. A clean v3 pair, read as v3.
// ---------------------------------------------------------------------------------------------
const clean = runCase('v3_clean', {
	dump: table(DUMP_V3, [
		// explicit non-identity mapping, full body, own clock and connection
		dumpRow(DUMP_V3, { raw: 1800, logical: 1203, map: 'yes', ts: '2026-11-09T05:00:01.100Z', conn: 'ab12cd34-000001' }),
		// explicit IDENTITY pair: the number does not move, yet the mapping was applied
		dumpRow(DUMP_V3, { time: '05:00:01.200', raw: 15, logical: 15, raw_name: 'eServer_PONG', logical_name: 'eServer_PONG', map: 'yes', pkt: 2, hex: '0F-00', ts: '2026-11-09T05:00:01.200Z', conn: 'ab12cd34-000002' }),
		// gate off: raw != logical is impossible here, but the vocabulary must still read as false
		dumpRow(DUMP_V3, { time: '05:00:01.300', raw: 498, logical: 498, raw_name: 'eServer_COMPETITION_EVENT_GAME_STATE_ACK', logical_name: 'eServer_LEVEL_UP_ME_ACK', map: 'no', pkt: 6, hex: 'F2-03-01-02-03-04', ts: '2026-11-09T05:00:01.300Z', conn: 'ab12cd34-000001' }),
		// clipped body, stated by the writer, still consistent
		dumpRow(DUMP_V3, { time: '05:00:01.400', raw: 1004, logical: 429, raw_name: 'eServer_GAME_OPTION_SET_REQ', logical_name: 'eServer_GAME_OPTION_SET_REQ', map: 'no', pkt: 734, cap: 16, trunc: 'yes', flag: 'UNHANDLED', hex: Array.from({ length: 16 }, (_, i) => (i + 1).toString(16).padStart(2, '0').toUpperCase()).join('-'), ts: '2026-11-09T05:00:01.400Z', conn: 'ab12cd34-000003' }),
		// TX direction on a second connection
		dumpRow(DUMP_V3, { time: '05:00:02.000', dir: 'S->C', raw: 1478, logical: 498, raw_name: 'eServer_LEVEL_UP_ME_ACK', logical_name: 'eServer_COMPETITION_EVENT_GAME_STATE_ACK', map: 'yes', pkt: 8, hex: '02-00-00-00-00-00-00-00', ts: '2026-11-09T05:00:02.000Z', conn: 'ab12cd34-000002' }),
	]),
	seen: table(SEEN_V3, [
		seenRow(SEEN_V3, { raw: 1800, logical: 1203, map: 'yes', ts: '2026-11-09T05:00:01.100Z', conn: 'ab12cd34-000001' }),
		seenRow(SEEN_V3, { first: '05:00:01.300', raw: 498, logical: 498, map: 'no', pkt: 6, ts: '2026-11-09T05:00:01.300Z', conn: 'ab12cd34-000001' }),
		seenRow(SEEN_V3, { first: '05:00:02.000', dir: 'S->C', raw: 1478, logical: 498, map: 'yes', pkt: 8, ts: '2026-11-09T05:00:02.000Z', conn: 'ab12cd34-000002' }),
	]),
});
const cleanAll = clean;

// ---------------------------------------------------------------------------------------------
// 2. Contradictory v3 rows: each defect alone, reported and left as recorded.
// ---------------------------------------------------------------------------------------------
const contradiction = (extra) => runCase('v3_bad', {
	dump: table(DUMP_V3, [dumpRow(DUMP_V3, extra)]),
	seen: table(SEEN_V3, [seenRow(SEEN_V3, {})]),
});

const badTs = contradiction({ ts: '09/11/2026 05:00', conn: 'ab12cd34-000009' });
const emptyTs = contradiction({ ts: '', conn: 'ab12cd34-000009' });
const tokenTs = contradiction({ ts: 'unknown', conn: 'ab12cd34-000009' });
const noConn = contradiction({ conn: 'unknown' });
const emptyConn = contradiction({ conn: '' });
const hexTooLong = contradiction({ pkt: 2, hex: '08-07-01-40' });
const capBelow = contradiction({ pkt: 16, cap: 4, trunc: 'yes', hex: Array.from({ length: 16 }, (_, i) => (i + 1).toString(16).padStart(2, '0').toUpperCase()).join('-') });
const capAbove = contradiction({ pkt: 16, cap: 16, trunc: 'no', hex: '01-02' });
const truncFalsePartial = contradiction({ pkt: 16, cap: 4, trunc: 'no', hex: '01-02-03-04' });
const badVocab = contradiction({ map: 'maybe' });
const yesNoVocab = contradiction({ map: 'no' });
const legacyVocab = contradiction({ map: 'True', ts: '2026-11-09T05:00:01.500Z' });
const seenOnly = runCase('v3_seen_body', {
	dump: table(DUMP_V3, []),
	seen: table(SEEN_V3, [seenRow(SEEN_V3, { conn: 'ab12cd34-000020' })]),
});

// ---------------------------------------------------------------------------------------------
// 3. v1 and v2 artifacts read next to v3, without inventing provenance.
// ---------------------------------------------------------------------------------------------
const v1 = runCase('legacy_v1', {
	dump: table(DUMP_V1, [
		dumpRow(DUMP_V1, { raw: 1800, logical: 1203, map: '', pkt: 4, hex: '08-07-01-40' }),
		dumpRow(DUMP_V1, { time: '05:00:02.000', dir: 'S->C', raw: 2, logical: 2, map: '', pkt: 8, hex: '02-00-00-00-00-00-00-00' }),
	]),
	seen: table(SEEN_V1, [
		seenRow(SEEN_V1, { raw: 1800, logical: 1203, map: '' }),
		seenRow(SEEN_V1, { first: '05:00:02.000', dir: 'S->C', raw: 2, logical: 2, map: '' }),
	]),
});
const v2 = runCase('legacy_v2', {
	dump: table(DUMP_V2, [
		// v2 had the derived rule: raw != logical WAS the mapping column. Reading it as recorded is
		// the point — the intake must not re-derive anything for any schema.
		dumpRow(DUMP_V2, { raw: 1800, logical: 1203, map: 'True', pkt: 4, hex: '08-07-01-40' }),
		dumpRow(DUMP_V2, { time: '05:00:01.300', raw: 15, logical: 15, raw_name: 'eServer_PONG', logical_name: 'eServer_PONG', map: 'False', pkt: 2, hex: '0F-00' }),
		// sits exactly on the second session marker: the legacy join is ambiguous here
		dumpRow(DUMP_V2, { time: '05:00:02.000', dir: 'S->C', raw: 2, logical: 2, raw_name: 'eServer_LOGIN_OK_ACK', logical_name: 'eServer_LOGIN_OK_ACK', map: 'False', pkt: 8, hex: '02-00-00-00-00-00-00-00' }),
	]),
	seen: table(SEEN_V2, [seenRow(SEEN_V2, { raw: 1800, logical: 1203, map: 'True' })]),
});
// A v2-width row under a v3 header must be rejected, never silently re-flowed into 20 columns.
const mixed = runCase('v3_header_v2_rows', {
	dump: table(DUMP_V3, [
		dumpRow(DUMP_V3, { conn: 'ab12cd34-000030' }),
		dumpRow(DUMP_V2, { time: '05:00:01.200', raw: 15, logical: 15, map: 'True' }),
	]),
	seen: table(SEEN_V3, []),
});
// Column order shuffled but still naming connection_id: recognised as a loose v3, still read by name.
const REORDERED = DUMP_V2.concat(['connection_id', 'timestamp_utc']);
const shuffled = runCase('v3_reordered', {
	dump: table(REORDERED, [
		['05:00:01.100', 'C->S', 'login', '1800', 'eServer_GET_AVATAR_REQ', 'csv+enum', '1203',
			'eServer_GET_AVATAR_REQ', 'enum', 'yes', OUTER, '4', '4', 'no', '', '127.0.0.1', '1',
			'08-07-01-40', 'ab12cd34-000040', '2026-11-09T05:00:01.100Z'].join('\t'),
	]),
	seen: table(SEEN_V3, []),
});

// ---------------------------------------------------------------------------------------------
// assertions
// ---------------------------------------------------------------------------------------------
check('schema detection reports the version of each source file', () => {
	const det = Object.values(cleanAll.manifest.schema_detection).map(x => x.schema).sort();
	assert.deepStrictEqual(det, ['dump-v3', 'intercept-v2', 'seen-v3']);
});

check('v3 rows keep their recorded timestamp and connection id', () => {
	const d = cleanAll.records.filter(r => r.source_kind === 'protocol_dump');
	assert.strictEqual(d.length, 5);
	assert.ok(d.every(r => r.provenance_status === 'recorded'), JSON.stringify(d.map(r => r.provenance_status)));
	assert.deepStrictEqual(d.map(r => r.timestamp_utc), [
		'2026-11-09T05:00:01.100Z', '2026-11-09T05:00:01.200Z', '2026-11-09T05:00:01.300Z',
		'2026-11-09T05:00:01.400Z', '2026-11-09T05:00:02.000Z',
	]);
	assert.strictEqual(cleanAll.records.filter(r => r.timestamp_basis === 'recorded_utc').length, 8,
		'five dump + three seen rows carry a recorded instant');
});

check('the local time column and the recorded instant stay separate fields', () => {
	const r = cleanAll.records.find(x => x.source_kind === 'protocol_dump' && x.wire_raw === 15);
	assert.strictEqual(r.time, '05:00:01.200');
	assert.strictEqual(r.timestamp_utc, '2026-11-09T05:00:01.200Z');
	assert.strictEqual(r.date, '2026-11-09');
	assert.strictEqual(r.date_basis, 'row_timestamp_utc');
});

check('a v3 row is dated from its own stamp, not from the session join', () => {
	const future = runCase('v3_date_independence', {
		dump: table(DUMP_V3, [dumpRow(DUMP_V3, {
			// a local time that matches neither session window, and a stamp on another calendar day
			time: '12:00:02.000', ts: '2026-11-10T05:00:01.100Z', conn: 'ab12cd34-000050',
		})]),
		seen: table(SEEN_V3, []),
	});
	const r = future.records.find(x => x.source_kind === 'protocol_dump');
	assert.strictEqual(r.date, '2026-11-10', 'date=' + r.date);
	assert.strictEqual(r.date_basis, 'row_timestamp_utc');
});

check('an explicit identity pair is read as mapping_applied=true', () => {
	const r = cleanAll.records.find(x => x.source_kind === 'protocol_dump' && x.wire_raw === 15);
	assert.strictEqual(r.logical, 15);
	assert.strictEqual(r.mapping_applied, 'true', 'mapping_applied=' + r.mapping_applied);
});

check('raw != logical with mapping_applied=false is kept false, never re-derived true', () => {
	// 1800 -> 1203 with map=no: the old derived rule would have called this true.
	const gateOff = runCase('v3_no_rederive', {
		dump: table(DUMP_V3, [dumpRow(DUMP_V3, { raw: 1800, logical: 1203, map: 'no', conn: 'ab12cd34-000060' })]),
		seen: table(SEEN_V3, []),
	});
	const r = gateOff.records.find(x => x.source_kind === 'protocol_dump');
	assert.strictEqual(r.wire_raw, 1800);
	assert.strictEqual(r.logical, 1203);
	assert.strictEqual(r.mapping_applied, 'false', 'mapping_applied=' + r.mapping_applied);
	assert.strictEqual(r.metadata_status, 'consistent');
	assert.deepStrictEqual(r.metadata_issues, []);
});

check('consistent v3 rows produce no metadata issues', () => {
	const bad = cleanAll.records.filter(r => r.metadata_status !== 'consistent');
	assert.deepStrictEqual(bad.map(r => r.metadata_issues), [], JSON.stringify(bad.map(r => r.metadata_issues)));
	assert.deepStrictEqual(cleanAll.manifest.coverage.metadata_issue_codes, {},
		'a clean run must report no issue codes at all');
});

check('truncated bodies stay consistent when cap_len matches the hex actually captured', () => {
	const r = cleanAll.records.find(x => x.source_kind === 'protocol_dump' && x.wire_raw === 1004);
	assert.strictEqual(r.pkt_len, 734);
	assert.strictEqual(r.cap_len, 16);
	assert.strictEqual(r.hex_bytes, 16);
	assert.strictEqual(r.truncated, 'true');
	assert.strictEqual(r.metadata_status, 'consistent', JSON.stringify(r.metadata_issues));
});

check('distinct connection ids are counted, not deduplicated away', () => {
	assert.strictEqual(cleanAll.manifest.counts.distinct_connection_ids, 3,
		'count=' + cleanAll.manifest.counts.distinct_connection_ids);
	assert.strictEqual(cleanAll.manifest.counts.records_with_recorded_utc_timestamp, 8);
	assert.strictEqual(cleanAll.manifest.counts.records_with_recorded_connection_id, 8);
});

check('an unparsable v3 timestamp is reported and the row is kept as recorded', () => {
	const r = badTs.records.find(x => x.source_kind === 'protocol_dump');
	assert.strictEqual(r.timestamp_utc, null);
	assert.ok(r.metadata_issues.includes('timestamp_utc_unparsable'), JSON.stringify(r.metadata_issues));
	assert.strictEqual(r.metadata_status, 'inconsistent');
	assert.strictEqual(r.connection_id, 'ab12cd34-000009', 'the readable half stays readable');
	assert.strictEqual(r.provenance_status, 'partial');
	// with no recorded instant the row falls back to the legacy join instead of being dropped
	assert.ok(['intercept_session_window', 'ambiguous_multiple_session_windows', 'no_session_window']
		.includes(r.date_basis), 'date_basis=' + r.date_basis);
});

check('an empty and a not-recorded timestamp get different codes', () => {
	const a = emptyTs.records.find(x => x.source_kind === 'protocol_dump');
	const b = tokenTs.records.find(x => x.source_kind === 'protocol_dump');
	assert.ok(a.metadata_issues.includes('timestamp_utc_missing_v3'), JSON.stringify(a.metadata_issues));
	assert.ok(b.metadata_issues.includes('timestamp_utc_not_recorded'), JSON.stringify(b.metadata_issues));
	assert.ok(!a.metadata_issues.includes('timestamp_utc_not_recorded'));
	assert.ok(!b.metadata_issues.includes('timestamp_utc_missing_v3'));
});

check('a v3 row without a connection id is flagged, not given a synthetic one', () => {
	for (const c of [noConn, emptyConn]) {
		const r = c.records.find(x => x.source_kind === 'protocol_dump');
		assert.strictEqual(r.connection_id, null);
		assert.ok(r.metadata_issues.includes('connection_id_not_recorded_v3'), JSON.stringify(r.metadata_issues));
		assert.strictEqual(r.provenance_status, 'partial', 'the recorded stamp still counts');
	}
});

check('hex_bytes greater than pkt_len is a contradiction, values untouched', () => {
	const r = hexTooLong.records.find(x => x.source_kind === 'protocol_dump');
	assert.ok(r.metadata_issues.includes('hex_bytes_exceeds_pkt_len'), JSON.stringify(r.metadata_issues));
	assert.strictEqual(r.pkt_len, 2, 'pkt_len must not be rewritten to 4');
	assert.strictEqual(r.hex_bytes, 4, 'hex_bytes must not be truncated to 2');
});

check('cap_len below and above the captured bytes are separate codes', () => {
	const below = capBelow.records.find(x => x.source_kind === 'protocol_dump');
	const above = capAbove.records.find(x => x.source_kind === 'protocol_dump');
	assert.ok(below.metadata_issues.includes('cap_len_below_hex_bytes'), JSON.stringify(below.metadata_issues));
	assert.ok(above.metadata_issues.includes('cap_len_above_hex_bytes'), JSON.stringify(above.metadata_issues));
});

check('truncated=false without the full body is refused as evidence', () => {
	const r = truncFalsePartial.records.find(x => x.source_kind === 'protocol_dump');
	assert.ok(r.metadata_issues.includes('truncated_false_without_full_hex'), JSON.stringify(r.metadata_issues));
	assert.strictEqual(r.truncated, 'false', 'the as-recorded statement is kept, not overwritten');
});

check('an unrecognised mapping_applied vocabulary is flagged', () => {
	const r = badVocab.records.find(x => x.source_kind === 'protocol_dump');
	assert.ok(r.metadata_issues.includes('mapping_applied_value_unrecognized'), JSON.stringify(r.metadata_issues));
});

check('yes/no and True/False land on the same tri-state', () => {
	const n = yesNoVocab.records.find(x => x.source_kind === 'protocol_dump');
	const t = legacyVocab.records.find(x => x.source_kind === 'protocol_dump');
	assert.strictEqual(n.mapping_applied, 'false');
	assert.strictEqual(t.mapping_applied, 'true');
	assert.strictEqual(n.metadata_status, 'consistent');
	assert.strictEqual(t.metadata_status, 'consistent');
});

check('seen rows have no body column, so cap_len consistency is not demanded of them', () => {
	const r = seenOnly.records.find(x => x.source_kind === 'opcodes_seen');
	assert.strictEqual(r.body_status, 'not_recorded');
	assert.strictEqual(r.metadata_status, 'consistent', JSON.stringify(r.metadata_issues));
	assert.ok(r.limitations.includes('seen_file_has_no_body_column'));
});

check('v1 artifacts stay as-recorded: no provenance is invented', () => {
	const det = Object.values(v1.manifest.schema_detection).map(x => x.schema).sort();
	assert.deepStrictEqual(det, ['dump-v1', 'intercept-v2', 'seen-v1']);
	for (const r of v1.records) {
		assert.strictEqual(r.provenance_status, 'not_recorded', r.source_kind + ' ' + r.source_line);
		assert.strictEqual(r.timestamp_utc, null);
		assert.strictEqual(r.connection_id, null);
		assert.deepStrictEqual(r.metadata_issues.filter(c => /timestamp|connection/.test(c)), []);
	}
});

check('v2 artifacts stay as-recorded and keep the legacy date join', () => {
	const det = Object.values(v2.manifest.schema_detection).map(x => x.schema).sort();
	assert.deepStrictEqual(det, ['dump-v2', 'intercept-v2', 'seen-v2']);
	const dump = v2.records.filter(r => r.source_kind === 'protocol_dump');
	// Every half of the provenance contract, checked separately: a reader that invented a connection
	// id for a file that never recorded one would otherwise slip through on the timestamp alone.
	assert.ok(v2.records.every(r => r.provenance_status === 'not_recorded' && r.timestamp_utc === null
		&& r.timestamp_basis === null && r.connection_id === null));
	assert.ok(dump.every(r => r.metadata_issues.filter(c => /timestamp|connection/.test(c)).length === 0));
	const ambiguous = dump.find(r => r.wire_raw === 2);
	assert.strictEqual(ambiguous.date_basis, 'ambiguous_multiple_session_windows',
		'date_basis=' + ambiguous.date_basis);
	assert.strictEqual(dump.find(r => r.wire_raw === 1800).date_basis, 'intercept_session_window');
	// the v2 derived column is read as the statement the file makes, not re-derived
	assert.strictEqual(ambiguous.mapping_applied, 'false');
});

check('a v2-width row under a v3 header is rejected with its coordinates', () => {
	const rej = mixed.rejected.find(r => /column_count_18_expected_20/.test(r.reason));
	assert.ok(rej, 'no width rejection: ' + JSON.stringify(mixed.rejected.map(r => r.reason)));
	assert.strictEqual(rej.source_line, '3');
	assert.strictEqual(rej.disposition, 'retained_not_discarded');
	assert.strictEqual(mixed.records.filter(r => r.source_kind === 'protocol_dump').length, 1);
});

check('a shuffled v3 column order is still read by name', () => {
	const r = shuffled.records.find(x => x.source_kind === 'protocol_dump');
	const detected = Object.values(shuffled.manifest.schema_detection).map(x => x.schema);
	assert.ok(detected.includes('dump-v3?'), JSON.stringify(detected));
	assert.strictEqual(r.connection_id, 'ab12cd34-000040');
	assert.strictEqual(r.timestamp_utc, '2026-11-09T05:00:01.100Z');
});

check('intercept rows keep no provenance in any schema', () => {
	const ints = cleanAll.records.filter(r => r.source_kind === 'intercept');
	assert.ok(ints.length >= 2);
	assert.ok(ints.every(r => r.provenance_status === 'not_recorded' && r.timestamp_utc === null));
});

check('several sessions are still correlated per session, independent of v3 stamps', () => {
	assert.strictEqual(cleanAll.sessions.intercept_sessions.length, 2);
	assert.strictEqual(cleanAll.sessions.server_processes.length, 1);
	assert.strictEqual(cleanAll.sessions.server_processes[0].client_protocol_versions[0].client_ver, '2498');
});

check('the observation contract is byte-compatible with the published artifacts', () => {
	const published = fs.readFileSync(path.join(EVIDENCE, 'opcode_observations.tsv'), 'utf8').split('\r\n')[0];
	assert.strictEqual(cleanAll.observations.head.join('\t'), published,
		'the intake must not move a column the downstream classifier reads by index; 9J appends '
		+ 'body_rows_redacted + redacted_states after example_record_ids and republishes the artifacts to match');
});

check('the tool identifies the version that understands v4 redaction', () => {
	assert.strictEqual(cleanAll.toolVersion, 'capture-intake/3', cleanAll.toolVersion);
	assert.ok(/v3/.test(cleanAll.stdout), cleanAll.stdout);
});

check('--out keeps every produced file inside the scratch directory', () => {
	assert.deepStrictEqual(cleanAll.outFiles, [
		'capture_records.json', 'capture_records.tsv', 'intake_manifest.json',
		'opcode_observations.tsv', 'rejected_rows.tsv', 'sessions.json',
	]);
	for (const f of cleanAll.outFiles) {
		assert.ok(fs.realpathSync(path.join(cleanAll.dir, 'out', f)).startsWith(fs.realpathSync(TMP)), f);
	}
	const after = fs.existsSync(EVIDENCE)
		? fs.readdirSync(EVIDENCE).sort().map(f => f + '=' + sha1File(path.join(EVIDENCE, f)))
		: [];
	assert.deepStrictEqual(after, EVIDENCE_BEFORE, 'the published evidence directory changed');
});

check('inputs stay read-only and drift is still verified', () => {
	assert.deepStrictEqual(cleanAll.manifest.read_only_check.drifted_files, []);
	assert.ok(cleanAll.manifest.read_only_check.verified_files >= 4,
		'verified=' + cleanAll.manifest.read_only_check.verified_files);
	assert.strictEqual(cleanAll.manifest.contract.discarded_rows, 0);
});

check('the contract block states the 9I rules', () => {
	assert.strictEqual(cleanAll.manifest.contract.provenance_is_read_not_inferred,
		'v1_v2_rows_keep_provenance_status_not_recorded');
	assert.strictEqual(cleanAll.manifest.contract.mapping_applied_is_never_recomputed_from_opcodes, true);
	assert.strictEqual(cleanAll.manifest.contract.inconsistent_rows_are_reported_and_left_as_recorded, true);
	assert.strictEqual(cleanAll.manifest.contract.timestamp_utc_is_never_a_deduplication_key, true);
});

let failed = 0;
for (const [status, name] of cases) {
	if (status === 'FAIL') failed++;
	console.log(`${status}  ${name}`);
}
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${cases.length - failed}/${cases.length} increment-9I intake checks passed`);
if (failed) process.exitCode = 1;
