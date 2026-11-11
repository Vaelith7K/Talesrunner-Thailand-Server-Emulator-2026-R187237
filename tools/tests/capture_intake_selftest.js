// Task 12 Increment 8 — Part A self-test.
//
// The capture artifacts committed under bin/Logs/Agent are all pre-Increment-7 (v1) files, so
// running the intake against them alone leaves the v2 readers unexercised. This test writes
// small v2-shaped fixtures into a temp directory, runs tools/capture_intake.js against them,
// and asserts on what the intake produces — including the rows it must keep but not accept.
//
// Fixtures live in os.tmpdir() and are deleted afterwards: no synthetic capture file is ever
// placed where a real one would be read as evidence.
//
// Usage: node tools/tests/capture_intake_selftest.js
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const TOOL = path.join(ROOT, 'tools', 'capture_intake.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-intake-selftest-'));
const p = n => path.join(tmp, n);

const DUMP_V2 = [
	'time', 'dir', 'phase', 'raw_opcode', 'raw_name', 'raw_name_evidence', 'logical_opcode',
	'logical_name', 'logical_name_evidence', 'mapping_applied', 'scope', 'pkt_len', 'cap_len',
	'truncated', 'flag', 'ip', 'inner_raw_unresolved', 'hex',
].join('\t');

const SEEN_V2 = [
	'first', 'dir', 'raw_opcode', 'raw_name', 'raw_name_evidence', 'logical_opcode', 'logical_name',
	'logical_name_evidence', 'mapping_applied', 'pkt_len', 'flag',
].join('\t');

function writeFixtures() {
	// Row 1: RX reshuffle with mapping applied and a complete body (cap == pkt).
	// Row 2: body clipped by the capture cap.
	// Row 3: malformed — one column short, must land in the rejected ledger.
	// Row 4: unparsable wire, must be both recorded and rejected.
	// Row 5: TX direction, identity mapping, body clipped by the capture cap.
	// Row 6: zero-length packet carrying the explicit empty-body marker.
	const dump = [
		DUMP_V2,
		['05:00:01.100', 'C->S', 'login', '1800', 'eServer_GET_AVATAR_REQ', 'csv+enum', '1203',
			'eServer_GET_AVATAR_REQ', 'enum', 'True', 'AgentServer/OuterGameProtocol', '4', '4',
			'False', '', '127.0.0.1', '1', '08-07-01-40'].join('\t'),
		['05:00:01.200', 'C->S', 'login', '1004', 'eServer_GAME_OPTION_SET_REQ', 'csv', '429',
			'eServer_GAME_OPTION_SET_REQ', 'enum', 'True', 'AgentServer/OuterGameProtocol', '734', '16',
			'True', 'UNHANDLED', '127.0.0.1', '145', '3C-04-80-00'].join('\t'),
		['05:00:01.300', 'S->C', 'login', '71', 'eServer_GET_AVATAR_ACK'].join('\t'),
		['05:00:01.400', 'C->S', 'prelogin', 'not-a-number', 'x', '', '15', 'y', '', 'False',
			'AgentServer/OuterGameProtocol', '66', '66', 'False', '', '127.0.0.1', '8', '0F-00'].join('\t'),
		['05:00:01.500', 'S->C', 'login', '2', 'eServer_LOGIN_OK_ACK', 'csv', '2',
			'eServer_LOGIN_OK_ACK', 'enum', 'False', 'AgentServer/OuterGameProtocol', '263', '16',
			'True', '', '', '0', '02-00-C3-01'].join('\t'),
		// Row 6: zero-length packet — the writer's explicit empty-body marker is "-".
		['05:00:01.600', 'S->C', 'login', '9', 'eServer_NOTIFY_MY_UDP_ACK', 'csv', '9',
			'eServer_NOTIFY_MY_UDP_ACK', 'enum', 'False', 'AgentServer/OuterGameProtocol', '0', '0',
			'False', '', '', '0', '-'].join('\t'),
	].join('\r\n') + '\r\n';

	const seen = [
		SEEN_V2,
		['05:00:01.101', 'C->S', '1800', 'eServer_GET_AVATAR_REQ', 'csv+enum', '1203',
			'eServer_GET_AVATAR_REQ', 'enum', 'True', '4', ''].join('\t'),
		['05:00:01.501', 'S->C', '2', 'eServer_LOGIN_OK_ACK', 'csv', '2',
			'eServer_LOGIN_OK_ACK', 'enum', 'False', '263', ''].join('\t'),
		['05:00:01.600', 'C->S', '858', 'eServer_GetGameOption', 'enum', '653',
			'eServer_GAME_OPTION_GET_REQ', 'none', 'True', '3', 'LIVE'].join('\t'),
	].join('\r\n') + '\r\n';

	const intercept = [
		'',
		'===== intercept 2026-11-09 05:00:01 =====',
		'05:00:01.100  C->S  TCP  raw=1800 (0x708)  logical=1203 (0x4B3)  map=True  scope=AgentServer/OuterGameProtocol'
			+ '  eServer_GET_AVATAR_REQ[csv+enum]  eServer_GET_AVATAR_REQ[enum]  pkt=4  cap=4  trunc=False  ip=127.0.0.1',
		'             inner_raw_unresolved=1',
		'             08-07-01-40',
		'05:00:01.200  C->S  TCP  raw=1004 (0x3EC)  logical=429 (0x1AD)  map=True  scope=AgentServer/OuterGameProtocol'
			+ '  eServer_GAME_OPTION_SET_REQ[csv]  eServer_GAME_OPTION_SET_REQ[enum]  pkt=734  cap=16  trunc=True  ip=127.0.0.1  UNHANDLED',
		'             inner_raw_unresolved=145',
		'             3C-04-80-00',
		'             this third indented line exceeds the writer contract and must be rejected',
		'',
		'===== intercept 2026-11-09 05:00:02 =====',
		'05:00:02.000  S->C  TCP  raw=2 (0x2)  logical=2 (0x2)  map=False  scope=AgentServer/OuterGameProtocol'
			+ '  eServer_LOGIN_OK_ACK[csv]  eServer_LOGIN_OK_ACK[enum]  pkt=263  cap=16  trunc=True',
		'             inner_raw_unresolved=0',
		'             02-00-C3-01',
	].join('\r\n') + '\r\n';

	fs.writeFileSync(p('protocol_dump.tsv'), dump, 'utf8');
	fs.writeFileSync(p('opcodes_seen.tsv'), seen, 'utf8');
	fs.writeFileSync(p('intercept.txt'), intercept, 'utf8');

	fs.mkdirSync(p('Info'), { recursive: true });
	fs.writeFileSync(p('Info/20261109_045950_Agent.log'), [
		'2026-11-09 04:59:50.100 +07:00 [INF] Loading Settings.ini........Done',
		'2026-11-09 04:59:50.110 +07:00 [INF] ProtocolDebug=true',
		'2026-11-09 04:59:50.120 +07:00 [INF] EnableXignCode=false',
		'2026-11-09 04:59:50.130 +07:00 [INF] ServerBuild=2026-11-09 04:59',
		'2026-11-09 04:59:50.140 +07:00 [INF] AgentServer is listening on 127.0.0.1:9153',
		'2026-11-09 05:00:01.150 +07:00 [INF] Client protocol version userid:testuser ver:2498',
	].join('\r\n') + '\r\n', 'utf8');
}

function run() {
	const out = p('out');
	execFileSync(process.execPath, [
		TOOL,
		'--out', out,
		'--dump', p('protocol_dump.tsv'),
		'--seen', p('opcodes_seen.tsv'),
		'--intercept', p('intercept.txt'),
		'--agentlog', p('Info'),
	], { cwd: ROOT, stdio: 'pipe' });
	const read = f => JSON.parse(fs.readFileSync(path.join(out, f), 'utf8'));
	const tsv = f => {
		const lines = fs.readFileSync(path.join(out, f), 'utf8').split('\r\n').filter(l => l !== '');
		const head = lines[0].split('\t');
		return lines.slice(1).map(l => {
			const cells = l.split('\t');
		 const o = {};
			head.forEach((h, i) => { o[h] = cells[i]; });
			return o;
		});
	};
	return { manifest: read('intake_manifest.json'), records: read('capture_records.json').records,
		rejected: tsv('rejected_rows.tsv'), obs: tsv('opcode_observations.tsv'),
		sessions: read('sessions.json'), recordsTsv: tsv('capture_records.tsv') };
}

function main() {
	writeFixtures();
	const r = run();
	const checks = [];
	const check = (name, fn) => { try { fn(); checks.push(['PASS', name]); } catch (e) { checks.push(['FAIL', name + ' -> ' + e.message]); } };

	check('v2 dump/seen/intercept schemas auto-detected', () => {
		const d = Object.values(r.manifest.schema_detection);
		assert.deepStrictEqual(d.map(x => x.schema).sort(), ['dump-v2', 'intercept-v2', 'seen-v2']);
	});

	check('five dump rows and three seen rows and three intercept rows parsed', () => {
		const byKind = r.records.reduce((a, x) => { a[x.source_kind] = (a[x.source_kind] || 0) + 1; return a; }, {});
		assert.strictEqual(byKind.protocol_dump, 5, 'dump records');
		assert.strictEqual(byKind.opcodes_seen, 3, 'seen records');
		assert.strictEqual(byKind.intercept, 3, 'intercept records');
	});

	check('malformed dump row rejected but retained with coordinates', () => {
		const bad = r.rejected.find(x => /column_count/.test(x.reason));
		assert.ok(bad, 'no column-count rejection recorded');
		assert.strictEqual(bad.source_line, '4');
		assert.strictEqual(bad.disposition, 'retained_not_discarded');
		assert.ok(bad.raw.includes('eServer_GET_AVATAR_ACK'), 'raw text preserved');
	});

	check('unparsable wire recorded and rejected, never silently dropped', () => {
		const bad = r.rejected.find(x => x.reason === 'unparsable_wire_raw');
		assert.ok(bad, 'no wire-parse rejection');
		const rec = r.records.find(x => x.source_line === Number(bad.source_line) && x.source_kind === 'protocol_dump');
		assert.ok(rec, 'the same row is missing from the record set');
		assert.strictEqual(rec.wire_raw, null);
	});

	check('raw and logical bases kept separate for a reshuffled RX wire', () => {
		const rec = r.records.find(x => x.source_kind === 'protocol_dump' && x.wire_raw === 1800);
		assert.strictEqual(rec.logical, 1203);
		assert.strictEqual(rec.mapping_applied, 'true');
		assert.strictEqual(rec.scope, 'AgentServer/OuterGameProtocol');
		assert.strictEqual(rec.raw_name, 'eServer_GET_AVATAR_REQ');
		assert.strictEqual(rec.raw_name_evidence, 'csv+enum');
	});

	check('intercept v2 name/evidence pairs split on brackets, not whitespace', () => {
		const rec = r.records.find(x => x.source_kind === 'intercept' && x.wire_raw === 1004);
		assert.strictEqual(rec.raw_name, 'eServer_GAME_OPTION_SET_REQ');
		assert.strictEqual(rec.raw_name_evidence, 'csv');
		assert.strictEqual(rec.logical_name, 'eServer_GAME_OPTION_SET_REQ');
		assert.strictEqual(rec.truncated, 'true');
		assert.strictEqual(rec.cap_len, 16);
		assert.strictEqual(rec.inner_raw_unresolved, '145');
	});

	check('truncation is read from the column, never re-derived when already stated', () => {
		const complete = r.records.find(x => x.source_kind === 'protocol_dump' && x.wire_raw === 1800);
		assert.strictEqual(complete.truncated, 'false');
		assert.ok(!complete.limitations.includes('complete_because_captured_equals_pkt_len'),
			'arithmetic completeness must not fire on an explicit column');
	});

	check('seen rows have no body column and are not counted as empty bodies', () => {
		const seen = r.records.filter(x => x.source_kind === 'opcodes_seen');
		assert.ok(seen.every(x => x.body_status === 'not_recorded'));
		assert.ok(seen.every(x => x.limitations.includes('seen_file_has_no_body_column')));
	});

	check('dump v2 empty-body marker distinguishes absent from not-recorded', () => {
		const tx = r.records.find(x => x.source_kind === 'protocol_dump' && x.wire_raw === 9);
		// Increment 9J: the inventory no longer carries payload text or a per-row body digest at all,
		// so the four body states are separated by body_status alone — which is what this check needs.
		assert.ok(!('hex_text' in tx), 'no payload text is published for any row');
		assert.ok(!('hex_sha1' in tx), 'no per-row body digest is published for any row');
		assert.strictEqual(tx.body_status, 'absent', 'body_status=' + tx.body_status);
	});

	check('third indented line is rejected, not folded into the previous record', () => {
		const extra = r.rejected.find(x => x.reason === 'unexpected_continuation_line');
		assert.ok(extra, 'extra continuation line was not rejected');
		const rec = r.records.find(x => x.source_kind === 'intercept' && x.wire_raw === 1004);
		assert.strictEqual(rec.hex_bytes, 4, 'the extra line must not have altered the captured body');
	});

	check('observations aggregate support per source for one wire', () => {
		const o = r.obs.find(x => x.direction === 'C->S' && x.wire_raw === '1800');
		assert.strictEqual(o.support_protocol_dump, '1');
		assert.strictEqual(o.support_opcodes_seen, '1');
		assert.strictEqual(o.support_intercept, '1');
		assert.strictEqual(o.independent_source_files, '3');
		assert.strictEqual(o.body_completeness, 'complete_bodies_present');
	});

	check('a wire whose only bodies are clipped is reported as such', () => {
		const o = r.obs.find(x => x.direction === 'C->S' && x.wire_raw === '1004');
		assert.strictEqual(o.body_completeness, 'all_captured_bodies_truncated');
	});

	check('intercept sessions dated from markers and correlated to the server process', () => {
		const s = r.sessions.intercept_sessions;
		assert.strictEqual(s.length, 2);
		assert.strictEqual(s[0].server_process.protocol_debug, 'true');
		assert.strictEqual(s[0].server_process.log_file.endsWith('20261109_045950_Agent.log'), true);
		assert.strictEqual(r.sessions.server_processes[0].client_protocol_versions[0].client_ver, '2498');
	});

	check('dump rows dated only when exactly one session window accepts them', () => {
		const dated = r.records.filter(x => x.source_kind === 'protocol_dump' && x.date_basis);
		assert.strictEqual(dated.length, 5);
		assert.ok(dated.every(x => ['intercept_session_window', 'no_session_window', 'ambiguous_multiple_session_windows']
			.includes(x.date_basis)));
	});

	check('TSV record columns carry the normalized fields', () => {
		const row = r.recordsTsv.find(x => x.source_kind === 'intercept' && x.wire_raw === '1800');
		assert.strictEqual(row.logical, '1203');
		assert.strictEqual(row.pkt_len, '4');
		assert.strictEqual(row.hex_bytes, '4');
	});

	check('intake is read-only with respect to its inputs', () => {
		assert.deepStrictEqual(r.manifest.read_only_check.drifted_files, []);
		assert.strictEqual(r.manifest.read_only_check.verified_files, 4);
	});

	let failed = 0;
	for (const [status, name] of checks) {
		if (status === 'FAIL') failed++;
		console.log(`${status}  ${name}`);
	}
	fs.rmSync(tmp, { recursive: true, force: true });
	console.log(`\n${checks.length - failed}/${checks.length} capture-intake checks passed`);
	if (failed) process.exitCode = 1;
}

main();
