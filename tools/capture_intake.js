// Task 12 Increment 8 — Part A: offline capture intake.
//
// Reads the existing Agent diagnostic capture artifacts and writes a machine-readable
// evidence inventory. Read-only with respect to every input: originals are never
// rewritten, and nothing is discarded — malformed/incomplete rows are kept in a rejected
// ledger with their source coordinates so a later increment can re-import them after repair.
//
// Accepted inputs (schema version auto-detected from the header, never assumed):
//   * protocol_dump.tsv  v1 (11 cols, pre-Increment-7), v2 (18 cols, Increment 7) and
//                        v3 (20 cols, Increment 9I: + timestamp_utc + connection_id) and
//                        v4 (21 cols, Increment 9J: + redacted)
//   * opcodes_seen.tsv   v1 (8 cols), v2 (11 cols), v3 (13 cols) and v4 (14 cols)
//   * intercept.txt      session markers + per-session human rows (v1 wire=/map=, v2 raw=/logical=,
//                        v4 adds redacted= and puts the REDACTED token where the hex line was)
//   * Agent Info logs    ServerBuild / ProtocolDebug / EnableXignCode / "Client protocol version … ver:"
//
// Rotated and rolled-aside siblings (protocol_dump.tsv.1, *.pre-current-schema) are discovered
// too, because a schema rewrite moves the old-schema rows there instead of deleting them.
//
// This tool only records what the artifacts say. Evidence classification (NameMatched /
// SourceVerified / CaptureConfirmed / Conflict) is Part B and is NOT computed here.
//
// Increment 9I adds two things and only two: it reads the per-row provenance columns a v3 writer
// supplies, and it reports internal contradictions between the metadata columns instead of
// repairing them. It never back-fills a timestamp, a connection id or a mapping_applied value for
// a row whose schema does not carry one.
//
// Increment 9J (H-5) adds the body-withholding state and nothing else: a v4 row's `redacted` column
// is read as recorded, the REDACTED token is recognised as a withheld body rather than unparsable
// hex, and the account name the Info-log protocol-version line used to carry is no longer copied
// into the inventory. A pre-v4 row gets NO substitution: its redacted field stays null and it gains
// no limitation, because "this writer had no such column" is not a finding about the packet.
// 9J also closes the intake's own copy of the same defect — the payload hex text and the per-row
// body digest are no longer written into tracked artifacts (see publishRecord).
//
// Usage: node tools/capture_intake.js [--out reports/Task12/evidence]
//                                         [--dump p] [--seen p] [--intercept p] [--agentlog dir]
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = process.cwd();
const TOOL_VERSION = 'capture-intake/3';

function arg(name, dflt) {
	const i = process.argv.indexOf('--' + name);
	return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : dflt;
}

const OUT = path.resolve(ROOT, arg('out', path.join('reports', 'Task12', 'evidence')));
const DUMP = path.resolve(ROOT, arg('dump', path.join('bin', 'Logs', 'Agent', 'protocol_dump.tsv')));
const SEEN = path.resolve(ROOT, arg('seen', path.join('bin', 'Logs', 'Agent', 'opcodes_seen.tsv')));
const INTERCEPT = path.resolve(ROOT, arg('intercept', path.join('bin', 'Logs', 'Agent', 'intercept.txt')));
const AGENTLOGS = path.resolve(ROOT, arg('agentlog', path.join('bin', 'Logs', 'Agent', 'Info')));

const sha1 = buf => crypto.createHash('sha1').update(buf).digest('hex');
const shortId = (...parts) => sha1(parts.join('\u0001')).slice(0, 16);

function readText(file) {
	const buf = fs.readFileSync(file);
	let text = buf.toString("utf8");
	if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
	return text;
}

function exists(file) {
	try { return fs.statSync(file).isFile(); } catch { return false; }
}

// Discover a capture file plus its rotated / rolled-aside siblings, oldest schema first.
function discover(primary) {
	if (!exists(primary)) return [];
	const dir = path.dirname(primary);
	const base = path.basename(primary);
	const out = [primary];
	const siblings = fs.readdirSync(dir)
		.filter(f => f !== base && (f.startsWith(base + '.') || f.startsWith(base + '.pre-current-schema')))
		.sort();
	for (const f of siblings) out.push(path.join(dir, f));
	return out;
}

function fileMeta(file, kind) {
	const st = fs.statSync(file);
	return {
		kind,
		file: path.relative(ROOT, file).replace(/\\/g, '/'),
		bytes: st.size,
		mtime: st.mtime.toISOString(),
		sha1: sha1(fs.readFileSync(file)),
	};
}

// ---------------------------------------------------------------- normalized record

const UNKNOWN = 'unknown';

// A record is one observed protocol event. Fields absent from the source schema are left
// UNKNOWN (or null for numerics) with a limitation note — the intake never back-fills a
// value it cannot read, and never attributes a v1 single-basis name to a name basis.
function baseRecord(meta, lineNo, kind) {
	return {
		record_id: shortId(meta.file, lineNo, meta.sha1),
		source_kind: kind,
		source_file: meta.file,
		source_sha1: meta.sha1,
		source_line: lineNo,
		schema: UNKNOWN,
		session_id: null,
		time: null,
		date: null,
		date_basis: null,
		// Provenance as RECORDED by the writer (v3 only). 'time'/'date' stay the local clock time
		// and the inferred calendar date, so a recorded instant and an inferred one are never
		// merged into a single field.
		timestamp_utc: null,
		timestamp_basis: null,
		connection_id: null,
		provenance_status: 'not_recorded',
		// 'redacted' as RECORDED by the writer (v4 only): true = the body was withheld by the
		// capture-redaction policy, false = the body was eligible for recording. null means the
		// schema carries no such column, which is a statement about the writer, not the packet.
		redacted: null,
		// 'consistent' = no two recorded metadata fields contradict each other. This says nothing
		// about whether a value is evidence, and 'inconsistent' never gets repaired by rewriting.
		metadata_status: 'consistent',
		metadata_issues: [],
		direction: UNKNOWN,
		phase: UNKNOWN,
		wire_raw: null,
		raw_name: UNKNOWN,
		raw_name_evidence: UNKNOWN,
		logical: null,
		logical_name: UNKNOWN,
		logical_name_evidence: UNKNOWN,
		mapping_applied: UNKNOWN,
		scope: UNKNOWN,
		// 'outer' = the row states the Agent outer-protocol namespace, 'other' = it states a
		// different one, 'not_recorded' = the schema has no scope column (all v1 artifacts).
		// A row that names another namespace is never outer-protocol evidence.
		namespace_basis: 'not_recorded',
		pkt_len: null,
		cap_len: null,
		truncated: UNKNOWN,
		flag: '',
		ip: '',
		inner_raw_unresolved: UNKNOWN,
		hex_bytes: 0,
		hex_sha1: '',
		hex_text: '',
		body_status: 'not_recorded',
		limitations: [],
	};
}

function normDir(value) {
	const v = (value || '').trim();
	if (/^C->S$/i.test(v)) return 'C->S';
	if (/^S->C$/i.test(v)) return 'S->C';
	return null;
}

function normNum(value, max = 65535) {
	const v = (value === undefined || value === null ? '' : String(value)).trim();
	if (v === '' || v === '?') return null;
	if (!/^\d+$/.test(v)) return null;
	const n = Number(v);
	return n >= 0 && n <= max ? n : null;
}

function normBoolTri(value) {
	const v = String(value === undefined || value === null ? '' : value).trim().toLowerCase();
	// ProtocolDump writes "yes"/"no"; older fixtures and the tests write "True"/"False". Both
	// vocabularies are the same statement and must land on the same tri-state, otherwise a real
	// v2 capture would be read as neither truncated nor complete.
	if (v === 'true' || v === '1' || v === 'yes' || v === 'on') return 'true';
	if (v === 'false' || v === '0' || v === 'no' || v === 'off') return 'false';
	if (v === '' || v === '-') return UNKNOWN;
	return v;
}

// The scope column is a namespace statement, not a free-text label.
const OUTER_SCOPE = /^AgentServer\/OuterGameProtocol$/i;
function normNamespaceBasis(scope) {
	const v = String(scope === undefined || scope === null ? '' : scope).trim();
	if (v === '' || v === '-' || v === UNKNOWN) return 'not_recorded';
	return OUTER_SCOPE.test(v) ? 'outer' : 'other';
}

function normHex(value) {
	const v = String(value === undefined || value === null ? '' : value).trim();
	if (v === '' || v === '-') return { bytes: 0, sha1: '', text: '', absent: v === '-' };
	const legacyTruncated = /\.\.\.$/.test(v);
	const cleaned = v.replace(/-?\.\.\.$/, '').replace(/-$/, '');
	const tokens = cleaned.split('-').filter(Boolean);
	const allValid = tokens.every(t => /^[0-9A-Fa-f]{2}$/.test(t));
	return {
		bytes: tokens.length,
		sha1: allValid ? sha1(tokens.join(' ').toUpperCase()) : '',
		text: allValid ? tokens.join('-').toUpperCase() : '',
		absent: false,
		bad_tokens: !allValid,
		legacyTruncated,
	};
}

// A v4 redacted row states the withheld body with a WORD, never with hex-shaped text, so the
// difference between "the payload was empty" and "the payload exists but is not for here" is kept
// as two distinct body states instead of collapsing both into unparsable hex.
const REDACTED_HEX_TOKEN = /^REDACTED(\.\.\.)?$/i;
function newRedactedBody() {
	return { bytes: 0, sha1: '', text: '', absent: false, redacted: true };
}
function normBody(value) {
	const v = String(value === undefined || value === null ? '' : value).trim();
	return REDACTED_HEX_TOKEN.test(v) ? newRedactedBody() : normHex(v);
}

function setBody(rec, hexObj) {
	rec.hex_bytes = hexObj.bytes;
	rec.hex_sha1 = hexObj.sha1;
	rec.hex_text = hexObj.text;
	// 'redacted' is a third state: the writer saw a body and withheld it. It is neither 'present'
	// (bytes recorded) nor 'absent' (the source wrote an explicit empty-body marker) nor
	// 'not_recorded' (the source has no body column at all). None of the four may be merged.
	rec.body_status = hexObj.redacted ? 'redacted'
		: (hexObj.bytes > 0 ? 'present' : (hexObj.absent ? 'absent' : 'not_recorded'));
	if (hexObj.bad_tokens) rec.limitations.push('hex_tokens_unparsable');
	if (hexObj.legacyTruncated && rec.truncated === UNKNOWN) {
		rec.truncated = 'true';
		rec.limitations.push('truncated_inferred_from_hex_ellipsis');
	}
	// A schema without a truncation column can still prove completeness arithmetically: if the
	// bytes captured equal the declared packet length, nothing was clipped. Absence of an
	// ellipsis alone would not be enough, so this is the only path that may set 'false'.
	if (rec.truncated === UNKNOWN && rec.body_status === 'present'
		&& Number.isFinite(rec.pkt_len) && rec.pkt_len === rec.hex_bytes) {
		rec.truncated = 'false';
		rec.limitations.push('complete_because_captured_equals_pkt_len');
	}
}

// ---------------------------------------------------------------- provenance (v3) and consistency

const ISO_UTC_STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
// The token the v3 writer uses when a provenance column exists but this row has no value for it.
// It means "not recorded", and it is never promoted into a fabricated timestamp or connection id.
const NOT_RECORDED_TOKEN = /^(unknown|not_recorded|-)$/i;
// The token CaptureRedactionPolicy writes where an account name used to be. The intake emits it
// itself rather than copying whatever it found, so a pre-9J log line cannot smuggle a name onward.
const REDACTED_ACCOUNT = '<redacted>';

function issue(rec, code) {
	if (!rec.metadata_issues.includes(code)) rec.metadata_issues.push(code);
	rec.metadata_status = 'inconsistent';
}

// Read the two v3 columns. hasColumns is false for v1/v2 and for every intercept row, so an older
// artifact keeps provenance_status='not_recorded' with no invented value and no complaint: the
// intake is reporting what the file says, and the file says nothing here.
function setProvenance(rec, rawTimestamp, rawConnection, hasColumns) {
	if (!hasColumns) return;
	const t = String(rawTimestamp === undefined || rawTimestamp === null ? '' : rawTimestamp).trim();
	if (t === '') issue(rec, 'timestamp_utc_missing_v3');
	else if (NOT_RECORDED_TOKEN.test(t)) issue(rec, 'timestamp_utc_not_recorded');
	else if (!ISO_UTC_STAMP.test(t) || Number.isNaN(Date.parse(t))) issue(rec, 'timestamp_utc_unparsable');
	else {
		rec.timestamp_utc = t;
		rec.timestamp_basis = 'recorded_utc';
	}
	const c = String(rawConnection === undefined || rawConnection === null ? '' : rawConnection).trim();
	if (c === '' || NOT_RECORDED_TOKEN.test(c) || /[|\t]/.test(c)) issue(rec, 'connection_id_not_recorded_v3');
	else rec.connection_id = c;
	if (rec.timestamp_utc && rec.connection_id) rec.provenance_status = 'recorded';
	else if (rec.timestamp_utc || rec.connection_id) rec.provenance_status = 'partial';
}

// Read the v4 body-withholding state. hasColumns is false for every pre-v4 artifact, and then this
// returns without touching the record: no value, no limitation, no complaint. A v3 writer had no
// such column, which says nothing about whether its packet was sensitive, so inventing 'no' there
// would upgrade the evidence class of an old capture.
function setRedacted(rec, rawState, hasColumns) {
	if (!hasColumns) return;
	const v = String(rawState === undefined || rawState === null ? '' : rawState).trim().toLowerCase();
	if (v === 'yes' || v === 'true' || v === '1') rec.redacted = 'true';
	else if (v === 'no' || v === 'false' || v === '0') rec.redacted = 'false';
	else if (v === '') issue(rec, 'redacted_state_missing_v4');
	else if (NOT_RECORDED_TOKEN.test(v)) issue(rec, 'redacted_state_not_recorded');
	else issue(rec, 'redacted_state_unrecognized');
}

// Cross-field contradictions. The row keeps every as-recorded value — a repair would silently
// turn an unprovable row into a clean one — and the contradiction travels with it.
function validateMetadata(rec) {
	if (Number.isFinite(rec.pkt_len) && Number.isFinite(rec.hex_bytes) && rec.hex_bytes > rec.pkt_len) {
		issue(rec, 'hex_bytes_exceeds_pkt_len');
	}
	if (Number.isFinite(rec.cap_len) && rec.body_status !== 'not_recorded') {
		if (rec.cap_len < rec.hex_bytes) issue(rec, 'cap_len_below_hex_bytes');
		else if (rec.cap_len > rec.hex_bytes) issue(rec, 'cap_len_above_hex_bytes');
	}
	if (rec.truncated === 'false' && Number.isFinite(rec.pkt_len) && rec.hex_bytes !== rec.pkt_len) {
		issue(rec, 'truncated_false_without_full_hex');
	}
	if (rec.mapping_applied !== UNKNOWN && rec.mapping_applied !== 'true' && rec.mapping_applied !== 'false') {
		issue(rec, 'mapping_applied_value_unrecognized');
	}
	// v4 redaction state must agree with what the body columns actually carry. These are reported,
	// never repaired: a row that claims to be withheld while still holding bytes is exactly the
	// leak the increment was meant to close, and rewriting the claim would hide it.
	if (rec.redacted === 'true') {
		if (Number.isFinite(rec.cap_len) && rec.cap_len > 0) issue(rec, 'redacted_row_records_cap_len');
		if (rec.hex_bytes > 0) issue(rec, 'redacted_row_records_hex');
		if (rec.body_status !== 'redacted' && rec.source_kind === 'protocol_dump') {
			issue(rec, 'redacted_row_without_redaction_marker');
		}
		if (/^\d+$/.test(rec.inner_raw_unresolved)) issue(rec, 'redacted_row_leaks_inner_bytes');
	}
	if (rec.redacted === 'false' && rec.body_status === 'redacted') {
		issue(rec, 'redaction_marker_without_redacted_state');
	}
}

// ---------------------------------------------------------------- protocol_dump.tsv

const DUMP_V1 = ['time', 'dir', 'phase', 'wire', 'server', 'name', 'len', 'ip', 'flag', 'inner', 'hex'];
const DUMP_V2 = ['time', 'dir', 'phase', 'raw_opcode', 'raw_name', 'raw_name_evidence', 'logical_opcode',
	'logical_name', 'logical_name_evidence', 'mapping_applied', 'scope', 'pkt_len', 'cap_len',
	'truncated', 'flag', 'ip', 'inner_raw_unresolved', 'hex'];
// v3 keeps every v2 column in place and appends the two provenance columns, so a v2-width row can
// never be read as v3 and a v3 row is never mistaken for the older contract.
const DUMP_V3 = DUMP_V2.concat(['timestamp_utc', 'connection_id']);
// v4 keeps every v3 column in place and appends the body-withholding state (Increment 9J).
const DUMP_V4 = DUMP_V3.concat(['redacted']);

function parseDump(meta, lines, records, rejected) {
	const header = splitRow(lines[0]);
	let schema = UNKNOWN;
	let cols = null;
	if (DUMP_V4.join('\t') === header.join('\t')) { schema = 'dump-v4'; cols = DUMP_V4; }
	else if (DUMP_V3.join('\t') === header.join('\t')) { schema = 'dump-v3'; cols = DUMP_V3; }
	else if (DUMP_V2.join('\t') === header.join('\t')) { schema = 'dump-v2'; cols = DUMP_V2; }
	else if (DUMP_V1.join('\t') === header.join('\t')) { schema = 'dump-v1'; cols = DUMP_V1; }
	else if (header.includes('redacted')) { schema = 'dump-v4?'; cols = header; }
	else if (header.includes('connection_id')) { schema = 'dump-v3?'; cols = header; }
	else if (header.includes('raw_opcode')) { schema = 'dump-v2?'; cols = header; }
	else if (header.includes('wire')) { schema = 'dump-v1?'; cols = header; }

	if (schema === UNKNOWN) {
		rejected.push(rejectRow(meta, 1, 'unrecognised_header', lines[0]));
		return { schema: UNKNOWN, width: header.length };
	}

	const idx = {};
	cols.forEach((c, i) => { idx[c] = i; });
	const get = (f, c) => (idx[c] === undefined || idx[c] >= f.length ? '' : (f[idx[c]] || ''));
	const has = c => idx[c] !== undefined;

	for (let i = 1; i < lines.length; i++) {
		if (lines[i].trim() === '') continue;
		const f = splitRow(lines[i]);
		if (f.length !== cols.length) {
			rejected.push(rejectRow(meta, i + 1, `column_count_${f.length}_expected_${cols.length}`, lines[i]));
			continue;
		}
		const rec = baseRecord(meta, i + 1, 'protocol_dump');
		rec.schema = schema;
		rec.time = get(f, 'time').trim();
		rec.direction = normDir(get(f, 'dir')) || UNKNOWN;
		if (rec.direction === UNKNOWN) rejected.push(rejectRow(meta, i + 1, 'unparsable_direction', lines[i]));
		rec.phase = get(f, 'phase').trim() || UNKNOWN;

		if (schema.startsWith('dump-v2') || schema.startsWith('dump-v3') || schema.startsWith('dump-v4')) {
			rec.wire_raw = normNum(get(f, 'raw_opcode'));
			rec.raw_name = get(f, 'raw_name').trim() || UNKNOWN;
			rec.raw_name_evidence = get(f, 'raw_name_evidence').trim() || UNKNOWN;
			rec.logical = normNum(get(f, 'logical_opcode'));
			rec.logical_name = get(f, 'logical_name').trim() || UNKNOWN;
			rec.logical_name_evidence = get(f, 'logical_name_evidence').trim() || UNKNOWN;
			rec.mapping_applied = normBoolTri(get(f, 'mapping_applied'));
			rec.scope = get(f, 'scope').trim() || UNKNOWN;
			rec.namespace_basis = normNamespaceBasis(rec.scope);
			rec.pkt_len = normNum(get(f, 'pkt_len'), 0xffffffff);
			rec.cap_len = normNum(get(f, 'cap_len'), 0xffffffff);
			rec.truncated = normBoolTri(get(f, 'truncated'));
			rec.flag = get(f, 'flag').trim();
			rec.ip = get(f, 'ip').trim();
			rec.inner_raw_unresolved = get(f, 'inner_raw_unresolved').trim() || UNKNOWN;
			setBody(rec, normBody(get(f, 'hex')));
			setProvenance(rec, get(f, 'timestamp_utc'), get(f, 'connection_id'),
				has('timestamp_utc') || has('connection_id'));
			setRedacted(rec, get(f, 'redacted'), has('redacted'));
		} else {
			// v1 carries one name column and no length/cap/truncation columns. Its wire/server
			// pair and its (always '?') name are recorded, but the name basis is not attributable.
			rec.wire_raw = normNum(get(f, 'wire'));
			rec.logical = normNum(get(f, 'server'));
			const legacyName = get(f, 'name').trim();
			rec.raw_name = legacyName || UNKNOWN;
			rec.logical_name = legacyName || UNKNOWN;
			rec.mapping_applied = UNKNOWN;
			rec.scope = UNKNOWN;
			rec.pkt_len = normNum(get(f, 'len'), 0xffffffff);
			rec.cap_len = null;
			rec.truncated = UNKNOWN;
			rec.flag = get(f, 'flag').trim();
			rec.ip = get(f, 'ip').trim();
			rec.inner_raw_unresolved = get(f, 'inner').trim() || UNKNOWN;
			setBody(rec, normHex(get(f, 'hex')));
			rec.limitations.push('v1_single_name_column_basis_unattributed');
			rec.limitations.push('v1_no_cap_len_column');
		}
		if (rec.wire_raw === null) rejected.push(rejectRow(meta, i + 1, 'unparsable_wire_raw', lines[i]));
		validateMetadata(rec);
		records.push(rec);
	}
	return { schema, width: cols.length };
}

// ---------------------------------------------------------------- opcodes_seen.tsv

const SEEN_V1 = ['first', 'dir', 'wire', 'server', 'name', 'inner', 'len', 'flag'];
const SEEN_V2 = ['first', 'dir', 'raw_opcode', 'raw_name', 'raw_name_evidence', 'logical_opcode',
	'logical_name', 'logical_name_evidence', 'mapping_applied', 'pkt_len', 'flag'];
const SEEN_V3 = SEEN_V2.concat(['timestamp_utc', 'connection_id']);
const SEEN_V4 = SEEN_V3.concat(['redacted']);

function parseSeen(meta, lines, records, rejected) {
	const header = splitRow(lines[0]);
	let schema = UNKNOWN;
	let cols = null;
	if (SEEN_V4.join('\t') === header.join('\t')) { schema = 'seen-v4'; cols = SEEN_V4; }
	else if (SEEN_V3.join('\t') === header.join('\t')) { schema = 'seen-v3'; cols = SEEN_V3; }
	else if (SEEN_V2.join('\t') === header.join('\t')) { schema = 'seen-v2'; cols = SEEN_V2; }
	else if (SEEN_V1.join('\t') === header.join('\t')) { schema = 'seen-v1'; cols = SEEN_V1; }
	else if (header.includes('redacted')) { schema = 'seen-v4?'; cols = header; }
	else if (header.includes('connection_id')) { schema = 'seen-v3?'; cols = header; }
	else if (header.includes('raw_opcode')) { schema = 'seen-v2?'; cols = header; }
	else if (header.includes('wire')) { schema = 'seen-v1?'; cols = header; }

	if (schema === UNKNOWN) {
		rejected.push(rejectRow(meta, 1, 'unrecognised_header', lines[0]));
		return { schema: UNKNOWN, width: header.length };
	}
	const idx = {};
	cols.forEach((c, i) => { idx[c] = i; });
	const get = (f, c) => (idx[c] === undefined || idx[c] >= f.length ? '' : (f[idx[c]] || ''));
	const has = c => idx[c] !== undefined;

	for (let i = 1; i < lines.length; i++) {
		if (lines[i].trim() === '') continue;
		const f = splitRow(lines[i]);
		if (f.length !== cols.length) {
			rejected.push(rejectRow(meta, i + 1, `column_count_${f.length}_expected_${cols.length}`, lines[i]));
			continue;
		}
		const rec = baseRecord(meta, i + 1, 'opcodes_seen');
		rec.schema = schema;
		rec.time = get(f, 'first').trim();
		rec.direction = normDir(get(f, 'dir')) || UNKNOWN;
		rec.phase = UNKNOWN;
		if (schema.startsWith('seen-v2') || schema.startsWith('seen-v3') || schema.startsWith('seen-v4')) {
			rec.wire_raw = normNum(get(f, 'raw_opcode'));
			rec.raw_name = get(f, 'raw_name').trim() || UNKNOWN;
			rec.raw_name_evidence = get(f, 'raw_name_evidence').trim() || UNKNOWN;
			rec.logical = normNum(get(f, 'logical_opcode'));
			rec.logical_name = get(f, 'logical_name').trim() || UNKNOWN;
			rec.logical_name_evidence = get(f, 'logical_name_evidence').trim() || UNKNOWN;
			rec.mapping_applied = normBoolTri(get(f, 'mapping_applied'));
			rec.pkt_len = normNum(get(f, 'pkt_len'), 0xffffffff);
			rec.truncated = UNKNOWN;
			rec.flag = get(f, 'flag').trim();
			rec.inner_raw_unresolved = UNKNOWN;
			setProvenance(rec, get(f, 'timestamp_utc'), get(f, 'connection_id'),
				has('timestamp_utc') || has('connection_id'));
			setRedacted(rec, get(f, 'redacted'), has('redacted'));
		} else {
			rec.wire_raw = normNum(get(f, 'wire'));
			rec.logical = normNum(get(f, 'server'));
			const legacyName = get(f, 'name').trim();
			rec.raw_name = legacyName || UNKNOWN;
			rec.logical_name = legacyName || UNKNOWN;
			rec.mapping_applied = UNKNOWN;
			rec.pkt_len = normNum(get(f, 'len'), 0xffffffff);
			rec.truncated = UNKNOWN;
			rec.flag = get(f, 'flag').trim();
			rec.inner_raw_unresolved = get(f, 'inner').trim() || UNKNOWN;
			rec.limitations.push('v1_single_name_column_basis_unattributed');
		}
		// The seen file has no body column at all: a seen-only wire has no capture evidence of
		// its own body, and this must stay visible rather than defaulting to "empty body".
		rec.limitations.push('seen_file_has_no_body_column');
		validateMetadata(rec);
		records.push(rec);
	}
	return { schema, width: cols.length };
}

function splitRow(line) {
	return line.replace(/\r$/, '').split('\t');
}

// The rejected ledger keeps the offending line so a repaired row can be re-imported, but that line
// ends with the payload columns, and the ledger is a tracked file. Three or more hyphen-joined hex
// pairs can only be body text here, so they become a labelled word — never a placeholder that could
// be read as captured bytes.
const HEX_PAIR_RUN = /(?:[0-9A-Fa-f]{2}-){2,}[0-9A-Fa-f]{2}/g;
function withholdPayloadRuns(line) {
	return String(line).replace(HEX_PAIR_RUN, '[body-withheld-by-intake]');
}

function rejectRow(meta, lineNo, reason, raw) {
	const shown = withholdPayloadRuns(raw);
	return {
		record_id: shortId('rej', meta.file, lineNo, meta.sha1),
		source_file: meta.file,
		source_sha1: meta.sha1,
		source_line: lineNo,
		reason,
		raw: shown.length > 400 ? shown.slice(0, 400) + '…[truncated by intake]' : shown,
		disposition: 'retained_not_discarded',
	};
}

// ---------------------------------------------------------------- intercept.txt

const INTERCEPT_SESSION = /^===== intercept (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) =====\s*$/;
const INTERCEPT_V1 = /^(\d{2}:\d{2}:\d{2}\.\d{3})\s+(S->C|C->S)\s+(\S+)\s+wire=(\d+)\s+\(0x([0-9A-Fa-f]+)\)\s+map=(\d+)\s+(\S+)\s+len=(\d+)(.*)$/;
const INTERCEPT_V2 = /^(\d{2}:\d{2}:\d{2}\.\d{3})\s+(S->C|C->S)\s+(\S+)\s+raw=(\d+)\s+\(0x([0-9A-Fa-f]+)\)\s+logical=(\d+)\s+\(0x([0-9A-Fa-f]+)\)\s+map=(\S+)\s+scope=(\S+)\s+(.*?)(?:\s+pkt=(\d+)\s+cap=(\d+)\s+trunc=(\S+))(?:\s+redacted=(\S+))?(.*)$/;

function parseIntercept(meta, lines, records, rejected, sessions) {
	let currentSession = null;
	let pending = null;
	let sawAny = false;
	const schemas = new Set();
	let markers = 0;

	const flush = () => {
		if (!pending) return;
		if (!pending.hasBody) pending.rec.limitations.push('no_body_line_present');
		// intercept.txt has no provenance columns in any schema: its rows keep
		// provenance_status='not_recorded' and are dated from the session marker, as before.
		validateMetadata(pending.rec);
		records.push(pending.rec);
		if (pending.session) pending.session.record_count++;
		pending = null;
	};

	// A record is followed by at most two indented lines, in a fixed order (inner marker, then
	// body). Anything else in that position is a structural surprise and goes to the ledger
	// instead of being folded into the previous record.
	const takeContinuation = (line, i) => {
		const trimmed = line.trim();
		if (/^inner_raw_unresolved=/.test(trimmed)) {
			if (pending.hasInner) { rejected.push(rejectRow(meta, i + 1, 'duplicate_inner_raw_line', line)); return; }
			pending.rec.inner_raw_unresolved = trimmed.replace(/^inner_raw_unresolved=/, '').trim() || UNKNOWN;
			pending.hasInner = true;
			return;
		}
		if (pending.hasBody) { rejected.push(rejectRow(meta, i + 1, 'unexpected_continuation_line', line)); return; }
		// normBody, not normHex: a v4 writer prints the word REDACTED in this position, and a
		// withheld body is a recorded state, not unparsable hex.
		setBody(pending.rec, normBody(trimmed));
		pending.hasBody = true;
	};

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i].replace(/\r$/, '');
		const sm = INTERCEPT_SESSION.exec(line);
		if (sm) {
			flush();
			sawAny = true;
			markers++;
			currentSession = {
				session_id: shortId('sess', meta.file, sm[1] + ' ' + sm[2]),
				source_file: meta.file,
				source_line: i + 1,
				start_date: sm[1],
				start_time: sm[2],
				record_count: 0,
				record_ids: [],
			};
			sessions.push(currentSession);
			continue;
		}
		if (line.trim() === '') continue;

		if (/^\s{6,}\S/.test(line)) {
			if (pending) { takeContinuation(line, i); continue; }
			rejected.push(rejectRow(meta, i + 1, 'orphan_continuation_line', line));
			continue;
		}

		flush();
		let m = INTERCEPT_V2.exec(line);
		if (m) {
			sawAny = true;
			const rec = baseRecord(meta, i + 1, 'intercept');
			// A v4 writer adds `redacted=` to the same line; the label records which contract the
			// row actually follows rather than which file it came from.
			rec.schema = m[14] === undefined ? 'intercept-v2' : 'intercept-v4';
			schemas.add(rec.schema);
			rec.session_id = currentSession ? currentSession.session_id : null;
			rec.time = m[1];
			rec.direction = normDir(m[2]) || UNKNOWN;
			rec.wire_raw = normNum(m[4]);
			rec.logical = normNum(m[6]);
			rec.mapping_applied = normBoolTri(m[8]);
			rec.scope = m[9] || UNKNOWN;
			rec.namespace_basis = normNamespaceBasis(rec.scope);
			const label = (m[10] || '').trim();
			const parts = splitInterceptLabels(label);
			rec.raw_name = parts.rawName;
			rec.raw_name_evidence = parts.rawEvidence;
			rec.logical_name = parts.logicalName;
			rec.logical_name_evidence = parts.logicalEvidence;
			rec.pkt_len = normNum(m[11], 0xffffffff);
			rec.cap_len = normNum(m[12], 0xffffffff);
			rec.truncated = normBoolTri(m[13]);
			setRedacted(rec, m[14], m[14] !== undefined);
			const rest = (m[15] || '');
			const ipm = /\bip=(\S+)/.exec(rest);
			if (ipm) rec.ip = ipm[1];
			rec.flag = rest.replace(/\s*ip=\S+/, '').trim();
			pending = { rec, session: currentSession, hasBody: false, hasInner: false };
			if (currentSession) currentSession.record_ids.push(rec.record_id);
			continue;
		}
		m = INTERCEPT_V1.exec(line);
		if (m) {
			sawAny = true;
			const rec = baseRecord(meta, i + 1, 'intercept');
			rec.schema = 'intercept-v1';
			schemas.add(rec.schema);
			rec.session_id = currentSession ? currentSession.session_id : null;
			rec.time = m[1];
			rec.direction = normDir(m[2]) || UNKNOWN;
			rec.wire_raw = normNum(m[4]);
			rec.logical = normNum(m[6]);
			rec.mapping_applied = UNKNOWN;
			rec.scope = UNKNOWN;
			rec.pkt_len = normNum(m[8], 0xffffffff);
			const rest = (m[9] || '');
			const ipm = /\bip=(\S+)/.exec(rest);
			if (ipm) rec.ip = ipm[1];
			rec.flag = rest.replace(/\s*ip=\S+/, '').trim();
			// v1 prints a single '?' name and no cap/truncation columns; the hex line may end in
			// "..." which is the only truncation signal available, and is flagged as inferred.
			rec.limitations.push('v1_single_name_column_basis_unattributed');
			rec.limitations.push('v1_no_cap_len_column');
			pending = { rec, session: currentSession, hasBody: false, hasInner: false };
			if (currentSession) currentSession.record_ids.push(rec.record_id);
			continue;
		}
		rejected.push(rejectRow(meta, i + 1, 'unrecognised_row', line));
	}
	flush();
	if (!sawAny) rejected.push(rejectRow(meta, 1, 'empty_or_header_only', lines[0] || ''));
	return { schema: schemas.size ? [...schemas].join('|') : 'no_rows', width: markers };
}

// v2 renders names as "Name[Evidence]  Name[Evidence]"; the Agent-side name may itself contain
// spaces (e.g. cross-name routes), so split on the bracket boundaries rather than on whitespace.
function splitInterceptLabels(text) {
	const out = { rawName: UNKNOWN, rawEvidence: UNKNOWN, logicalName: UNKNOWN, logicalEvidence: UNKNOWN };
	const re = /([^\s\[\]]*)\[([^\]]*)\]/g;
	const hits = [];
	let m;
	while ((m = re.exec(text)) !== null) hits.push({ name: m[1], evidence: m[2] });
	if (hits.length >= 1) { out.rawName = hits[0].name || UNKNOWN; out.rawEvidence = hits[0].evidence || UNKNOWN; }
	if (hits.length >= 2) { out.logicalName = hits[1].name || UNKNOWN; out.logicalEvidence = hits[1].evidence || UNKNOWN; }
	if (hits.length < 2) out.logicalName = UNKNOWN;
	return out;
}

// ---------------------------------------------------------------- Agent Info logs

const LOG_LINE = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3})\s+\S+\s+\[[A-Z]+\]\s?(.*)$/;

function parseAgentLog(meta, lines, serverSessions) {
	const ss = {
		source_file: meta.file,
		source_sha1: meta.sha1,
		lines: lines.length,
		started_at: null,
		server_build: null,
		protocol_debug: null,
		enable_xigncode: null,
		listening_on: null,
		relay_advertise_ip: null,
		client_protocol_versions: [],
	};
	for (const rawLine of lines) {
		const m = LOG_LINE.exec(rawLine.replace(/\r$/, ''));
		if (!m) continue;
		if (ss.started_at === null) ss.started_at = m[1];
		const body = m[2];
		let v;
		if ((v = /^ServerBuild=(.*)$/.exec(body))) ss.server_build = v[1].trim();
		else if ((v = /^ProtocolDebug=(.*)$/.exec(body))) ss.protocol_debug = v[1].trim();
		else if ((v = /^EnableXignCode=(.*)$/.exec(body))) ss.enable_xigncode = v[1].trim();
		else if ((v = /^AgentServer is listening on (\S+)$/.exec(body))) ss.listening_on = v[1];
		else if ((v = /^Relay advertise IP for LOGIN_OK:\s*(.*)$/.exec(body))) ss.relay_advertise_ip = v[1].trim();
		else if ((v = /^Client protocol version userid:(\S*) ver:(\S+)$/.exec(body))) {
			// H-5: the account name is login credential material, and the pre-9J writer printed it in
			// the clear here. The version is the fact this line is collected for, so it stays; the name
			// becomes a constant token even when the log predates redaction, because re-running the
			// intake must never copy a real account into a tracked artifact.
			ss.client_protocol_versions.push({ userid: REDACTED_ACCOUNT, client_ver: v[2], at: m[1] });
		}
	}
	// The log file name carries the process start stamp; prefer it when the first parsed line
	// is missing (some builds log nothing that matches LOG_LINE before the banner).
	const nameStamp = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})_/.exec(path.basename(meta.file));
	if (nameStamp) {
		ss.start_stamp_from_filename = `${nameStamp[1]}-${nameStamp[2]}-${nameStamp[3]} ${nameStamp[4]}:${nameStamp[5]}:${nameStamp[6]}`;
	}
	serverSessions.push(ss);
	return ss;
}

// Correlate an intercept session with the server process that was running at its start time.
// Deliberately conservative: the latest server start that is <= the session start. Ties and
// gaps are recorded rather than guessed away.
function correlate(sessions, serverSessions) {
	// Every stamp involved (log file name, log line, intercept marker) is the capture machine's
	// wall-clock, so both sides are parsed as local time — no offset is assumed or hardcoded.
	const toMs = s => Date.parse(String(s).replace(' ', 'T'));
	const starts = serverSessions
		.map(s => ({ file: s.source_file, ms: toMs(s.start_stamp_from_filename || s.started_at || ''), s }))
		.filter(s => !Number.isNaN(s.ms))
		.sort((a, b) => a.ms - b.ms);
	for (const sess of sessions) {
		const ms = toMs(sess.start_date + ' ' + sess.start_time);
		if (Number.isNaN(ms)) { sess.server_process = { match: 'unparsable_session_timestamp' }; continue; }
		let best = null;
		let tieCount = 0;
		for (const c of starts) {
			if (c.ms > ms) break;
			if (best && c.ms === best.ms) tieCount++;
			best = c;
		}
		if (!best) { sess.server_process = { match: 'no_server_start_at_or_before' }; continue; }
		sess.server_process = {
			match: tieCount > 0 ? 'ambiguous_tie_kept_earliest' : 'ok',
			log_file: best.file,
			started_at: best.s.start_stamp_from_filename || best.s.started_at,
			server_build: best.s.server_build,
			protocol_debug: best.s.protocol_debug,
			enable_xigncode: best.s.enable_xigncode,
		};
	}
}

// ---------------------------------------------------------------- date inference

// protocol_dump / opcodes_seen rows in v1 and v2 carry only HH:MM:SS.mmm — no date — so a bare row
// time can belong to any day the file covers. Each intercept session marker DOES carry a date, and
// its window runs from that marker to the next one. A row is dated only when exactly one window
// accepts it; anything else stays undated and is labelled ambiguous rather than guessed.
// A v3 row that recorded its own UTC instant is never routed through that inference: the join
// exists for artifacts that could not state a date, and a recorded value outranks an inferred one.
function assignInferredDates(records, sessions) {
	const windows = [];
	for (let i = 0; i < sessions.length; i++) {
		const s = sessions[i];
		const t0 = Date.parse(`${s.start_date}T${s.start_time}`);
		const next = sessions[i + 1];
		const t1 = next ? Date.parse(`${next.start_date}T${next.start_time}`) : Number.POSITIVE_INFINITY;
		if (Number.isNaN(t0)) continue;
		windows.push({ date: s.start_date, t0, t1 });
	}
	windows.sort((a, b) => a.t0 - b.t0);
	const byId = new Map(sessions.map(s => [s.session_id, s]));
	for (const r of records) {
		if (r.timestamp_utc) {
			r.date = r.timestamp_utc.slice(0, 10);
			r.date_basis = 'row_timestamp_utc';
			continue;
		}
		if (!r.time && !r.session_id) continue;
		if (r.session_id) {
			const s = byId.get(r.session_id);
			if (s) { r.date = s.start_date; r.date_basis = 'intercept_session_marker'; }
			continue;
		}
		if (!windows.length) continue;
		const matches = [];
		for (const w of windows) {
			const t = Date.parse(`${w.date}T${r.time}`);
			if (!Number.isNaN(t) && t >= w.t0 && t <= w.t1) matches.push(w);
		}
		if (matches.length === 1) {
			r.date = matches[0].date;
			r.date_basis = 'intercept_session_window';
		} else if (matches.length > 1) {
			r.date = '';
			r.date_basis = 'ambiguous_multiple_session_windows';
		} else {
			r.date = '';
			r.date_basis = 'no_session_window';
		}
	}
}

// ---------------------------------------------------------------- observations

// One row per (direction, wire_raw): what the artifacts show about that wire, with per-source
// support counts. Classification is NOT computed here — this is the input Part B consumes.
function buildObservations(records) {
	const map = new Map();
	for (const r of records) {
		if (r.wire_raw === null) continue;
		const key = r.direction + '\t' + r.wire_raw;
		let o = map.get(key);
		if (!o) {
			o = {
				direction: r.direction,
				wire_raw: r.wire_raw,
				support_protocol_dump: 0,
				support_opcodes_seen: 0,
				support_intercept: 0,
				distinct_source_files: new Set(),
				logical_values: new Set(),
				mapping_applied: new Set(),
				phases: new Set(),
				raw_names: new Set(),
				logical_names: new Set(),
				flags: new Set(),
				pkt_lens: new Set(),
				body_bytes_observed: new Set(),
				distinct_bodies: new Set(),
				bodies_present: 0,
				bodies_absent: 0,
				bodies_column_not_recorded: 0,
				// v4 only: rows whose body exists but was withheld by the capture-redaction policy.
				bodies_redacted: 0,
				redacted_states: new Set(),
				bodies_truncated_true: 0,
				bodies_truncated_false: 0,
				bodies_truncated_unknown: 0,
				schema_versions: new Set(),
				scopes: new Set(),
				non_outer_records: 0,
				limitations: new Set(),
				sessions: new Set(),
				first_time: null,
				last_time: null,
				example_record_ids: [],
			};
			map.set(key, o);
		}
		if (r.source_kind === 'protocol_dump') o.support_protocol_dump++;
		else if (r.source_kind === 'opcodes_seen') o.support_opcodes_seen++;
		else if (r.source_kind === 'intercept') o.support_intercept++;
		o.distinct_source_files.add(r.source_file);
		if (r.logical !== null) o.logical_values.add(String(r.logical));
		o.mapping_applied.add(r.mapping_applied);
		if (r.phase && r.phase !== UNKNOWN) o.phases.add(r.phase);
		if (r.raw_name && r.raw_name !== UNKNOWN) o.raw_names.add(r.raw_name);
		if (r.logical_name && r.logical_name !== UNKNOWN) o.logical_names.add(r.logical_name);
		if (r.flag) o.flags.add(r.flag);
		if (r.pkt_len !== null) o.pkt_lens.add(String(r.pkt_len));
		if (r.body_status === 'present') {
			o.bodies_present++;
			o.body_bytes_observed.add(String(r.hex_bytes));
			if (r.hex_sha1) o.distinct_bodies.add(r.hex_sha1);
		} else if (r.body_status === 'absent') {
			o.bodies_absent++;
		} else if (r.body_status === 'redacted') {
			o.bodies_redacted++;
		} else {
			o.bodies_column_not_recorded++;
		}
		if (r.redacted !== null) o.redacted_states.add(String(r.redacted));
		// Truncation is a statement about a body column; a source without one cannot vote, and a
		// body withheld by the redaction policy is not a truncated capture of a recorded body —
		// letting it vote would read "we refused to look" as "the payload is only partly known".
		if (r.body_status !== 'not_recorded' && r.body_status !== 'redacted') {
			if (r.truncated === 'true') o.bodies_truncated_true++;
			else if (r.truncated === 'false') o.bodies_truncated_false++;
			else o.bodies_truncated_unknown++;
		}
		o.schema_versions.add(r.schema);
		o.scopes.add(r.namespace_basis || 'not_recorded');
		if (r.namespace_basis === 'other') o.non_outer_records++;
		r.limitations.forEach(l => o.limitations.add(l));
		if (r.session_id) o.sessions.add(r.session_id);
		if (r.time) {
			if (o.first_time === null || r.time < o.first_time) o.first_time = r.time;
			if (o.last_time === null || r.time > o.last_time) o.last_time = r.time;
		}
		if (o.example_record_ids.length < 3) o.example_record_ids.push(r.record_id);
	}
	return [...map.values()].sort((a, b) =>
		a.direction.localeCompare(b.direction) || a.wire_raw - b.wire_raw);
}

// A wire whose every captured body is truncated can never prove a full layout, and a source
// without a body column cannot state anything about one. These two facts stay separate so a
// later classification step cannot read "no truncation flag seen" as "body is complete".
// Increment 9J adds a third, deliberately distinct fact: the writer knew the body and refused
// to record it. That is a policy decision, not a gap in the instrument, so it must never be
// counted as "no body recorded" and must never satisfy a completeness requirement.
function bodyCompleteness(o) {
	if (o.bodies_present === 0) {
		if (o.bodies_redacted > 0) return 'all_captured_bodies_redacted';
		return o.bodies_absent > 0 ? 'body_explicitly_absent' : 'no_body_recorded';
	}
	if (o.bodies_redacted > 0) return 'mixed_recorded_and_redacted';
	if (o.bodies_truncated_true === 0 && o.bodies_truncated_false === 0) return 'truncation_unstated';
	if (o.bodies_truncated_false === 0) return 'all_captured_bodies_truncated';
	if (o.bodies_truncated_true === 0) return 'complete_bodies_present';
	return 'mixed_complete_and_truncated';
}

function flattenObservation(o) {
	const set = s => (s.size ? [...s].sort().join('|') : '');
	const lens = [...o.pkt_lens].map(Number).filter(n => !Number.isNaN(n)).sort((a, b) => a - b);
	return {
		direction: o.direction,
		wire_raw: o.wire_raw,
		logical_values: set(o.logical_values),
		logical_value_count: o.logical_values.size,
		support_protocol_dump: o.support_protocol_dump,
		support_opcodes_seen: o.support_opcodes_seen,
		support_intercept: o.support_intercept,
		independent_source_files: o.distinct_source_files.size,
		source_files: set(o.distinct_source_files),
		schema_versions: set(o.schema_versions),
		namespace_basises: set(o.scopes),
		records_non_outer_namespace: o.non_outer_records,
		phases: set(o.phases),
		mapping_applied: set(o.mapping_applied),
		raw_names: set(o.raw_names),
		logical_names: set(o.logical_names),
		flags: set(o.flags),
		pkt_len_min: lens.length ? lens[0] : '',
		pkt_len_max: lens.length ? lens[lens.length - 1] : '',
		pkt_len_distinct: o.pkt_lens.size,
		body_rows_present: o.bodies_present,
		body_rows_absent: o.bodies_absent,
		body_column_not_recorded: o.bodies_column_not_recorded,
		body_bytes_max: o.body_bytes_observed.size
			? Math.max(...[...o.body_bytes_observed].map(Number)) : '',
		distinct_body_sha1: o.distinct_bodies.size,
		body_bytes_observed: set(o.body_bytes_observed),
		trunc_true: o.bodies_truncated_true,
		trunc_false: o.bodies_truncated_false,
		trunc_unknown: o.bodies_truncated_unknown,
		body_completeness: bodyCompleteness(o),
		sessions: o.sessions.size,
		first_time: o.first_time || '',
		last_time: o.last_time || '',
		limitations: set(o.limitations),
		example_record_ids: o.example_record_ids.join('|'),
		body_rows_redacted: o.bodies_redacted,
		redacted_states: set(o.redacted_states),
	};
}

// ---------------------------------------------------------------- output

const OBS_COLUMNS = [
	'direction', 'wire_raw', 'logical_values', 'logical_value_count', 'support_protocol_dump',
	'support_opcodes_seen', 'support_intercept', 'independent_source_files', 'source_files',
	'schema_versions', 'namespace_basises', 'records_non_outer_namespace',
	'phases', 'mapping_applied', 'raw_names', 'logical_names', 'flags',
	'pkt_len_min', 'pkt_len_max', 'pkt_len_distinct', 'body_rows_present', 'body_rows_absent',
	'body_column_not_recorded', 'body_bytes_max', 'distinct_body_sha1', 'body_bytes_observed',
	'trunc_true', 'trunc_false', 'trunc_unknown', 'body_completeness', 'sessions', 'first_time', 'last_time',
	'limitations', 'example_record_ids',
	// Increment 9J: the redaction counters are appended so every earlier column keeps its index.
	// A v1-v3 source recorded no redaction state at all, so both stay empty for the shipped corpus.
	'body_rows_redacted', 'redacted_states',
];

function tsv(rows, columns) {
	const esc = v => String(v === undefined || v === null ? '' : v).replace(/[\t\r\n]/g, ' ');
	const lines = [columns.join('\t')];
	for (const r of rows) lines.push(columns.map(c => esc(r[c])).join('\t'));
	return lines.join('\r\n') + '\r\n';
}

// H-5 at the offline end (Increment 9J). The intake is itself one of the diagnostic sinks this
// increment had to audit, and it had the same defect as the writer: it copied the hex text and a
// SHA-1 of every captured body into reports/Task12/evidence/capture_records.*, which is tracked in
// the repository. For the login-path rows already in the retained corpus that meant publishing the
// account/password frame content outright, plus a digest of a low-entropy credential body that an
// attacker can use to confirm a guess. Both fields are now withheld from every published row, in
// memory only for the per-wire tallies. Withholding is uniform rather than limited to the sensitive
// numbers on purpose: the intake holding its own copy of the sensitive opcode set would be a second
// policy able to drift from CaptureRedactionPolicy, and rule 9 makes the unclassified case withhold.
const PAYLOAD_FIELDS = ['hex_sha1', 'hex_text'];
function publishRecord(r) {
	const o = Object.assign({}, r);
	for (const f of PAYLOAD_FIELDS) delete o[f];
	return o;
}

const RECORD_COLUMNS = [
	'record_id', 'source_kind', 'schema', 'source_file', 'source_line', 'session_id', 'time',
	'date', 'date_basis',
	'direction', 'phase', 'wire_raw', 'raw_name', 'raw_name_evidence', 'logical', 'logical_name',
	'logical_name_evidence', 'mapping_applied', 'scope', 'namespace_basis',
	'pkt_len', 'cap_len', 'truncated', 'flag',
	// hex_bytes is a COUNT of captured bytes. The payload text and its digest are computed while
	// parsing (the per-wire distinct-body tally needs them) and are never published — see
	// publishRecord above for why a tracked artifact must not carry either.
	'ip', 'inner_raw_unresolved', 'hex_bytes', 'body_status', 'limitations',
	// Increment 9I: recorded provenance and self-contradiction findings, appended so every earlier
	// column keeps its position. Empty for a schema that recorded no provenance at all.
	'timestamp_utc', 'timestamp_basis', 'connection_id', 'provenance_status',
	'metadata_status', 'metadata_issues',
	// Increment 9J: the explicit redaction state as the source recorded it. Empty for a schema that
	// had no such column — an absent statement, never read as "not redacted".
	'redacted',
];

function main() {
	const started = new Date().toISOString();
	const records = [];
	const rejected = [];
	const sessions = [];
	const serverSessions = [];
	const sources = [];
	const missing = [];
	const parseInfo = {};

	const tsvSources = [
		{ kind: 'protocol_dump', primary: DUMP, parser: parseDump },
		{ kind: 'opcodes_seen', primary: SEEN, parser: parseSeen },
		{ kind: 'intercept', primary: INTERCEPT, parser: parseIntercept },
	];

	for (const src of tsvSources) {
		const files = discover(src.primary);
		if (!files.length) { missing.push({ kind: src.kind, file: path.relative(ROOT, src.primary).replace(/\\/g, '/') }); continue; }
		for (const file of files) {
			const meta = fileMeta(file, src.kind);
			const lines = readText(file).split('\n');
			sources.push(meta);
			const before = records.length;
			const rejBefore = rejected.length;
			if (src.parser === parseIntercept) meta.parser_result = src.parser(meta, lines, records, rejected, sessions);
			else meta.parser_result = src.parser(meta, lines, records, rejected);
			meta.rows_accepted = records.length - before;
			meta.rows_rejected = rejected.length - rejBefore;
			parseInfo[meta.file] = { schema: meta.parser_result.schema, accepted: meta.rows_accepted, rejected: meta.rows_rejected };
		}
	}

	let logDir = false;
	try { logDir = fs.statSync(AGENTLOGS).isDirectory(); } catch { logDir = false; }
	if (logDir) {
		for (const f of fs.readdirSync(AGENTLOGS).filter(n => /_Agent\.log$/.test(n)).sort()) {
			const file = path.join(AGENTLOGS, f);
			if (!exists(file)) continue;
			const meta = fileMeta(file, 'agent_info_log');
			const lines = readText(file).split('\n');
			sources.push(meta);
			parseAgentLog(meta, lines, serverSessions);
		}
	} else {
		missing.push({ kind: 'agent_info_log', file: path.relative(ROOT, AGENTLOGS).replace(/\\/g, '/') });
	}

	correlate(sessions, serverSessions);
	assignInferredDates(records, sessions);
	const observations = buildObservations(records).map(flattenObservation);

	fs.mkdirSync(OUT, { recursive: true });
	const write = (name, text) => fs.writeFileSync(path.join(OUT, name), text, 'utf8');

	write('capture_records.json', JSON.stringify({
		tool_version: TOOL_VERSION,
		generated_at_utc: started,
		read_only: true,
		// Increment 9J: this file is tracked, so it states in its own header what it deliberately
		// does not carry.
		body_payload_withheld: true,
		body_payload_note: 'hex text and per-row body digests are computed for the tallies and '
			+ 'removed before writing; see publishRecord in tools/capture_intake.js',
		records: records.map(publishRecord),
	}, null, 1));
	write('capture_records.tsv', tsv(records.map(publishRecord), RECORD_COLUMNS));
	write('opcode_observations.tsv', tsv(observations, OBS_COLUMNS));
	write('rejected_rows.tsv', tsv(rejected, ['record_id', 'source_file', 'source_line', 'reason', 'raw', 'disposition']));
	write('sessions.json', JSON.stringify({ intercept_sessions: sessions, server_processes: serverSessions }, null, 1));

	// Turn "read-only" from a claim into a check: re-hash every input after parsing and report
	// any drift instead of asserting that none happened.
	const violations = [];
	for (const s of sources) {
		if (sha1(fs.readFileSync(path.resolve(ROOT, s.file))) !== s.sha1) violations.push(s.file);
	}
	const tally = (rows, key) => rows.reduce((a, r) => { const v = r[key] === null || r[key] === undefined ? 'null' : String(r[key]); a[v] = (a[v] || 0) + 1; return a; }, {});

	write('intake_manifest.json', JSON.stringify({
		tool_version: TOOL_VERSION,
		generated_at_utc: started,
		root: path.basename(ROOT),
		read_only: true,
		read_only_check: { verified_files: sources.length, drifted_files: violations },
		inputs: sources,
		missing_inputs: missing,
		schema_detection: parseInfo,
		counts: {
			records: records.length,
			rejected_rows: rejected.length,
			intercept_sessions: sessions.length,
			server_processes: serverSessions.length,
			distinct_wires_observed: observations.length,
			records_with_recorded_utc_timestamp: records.filter(r => r.timestamp_utc).length,
			records_with_recorded_connection_id: records.filter(r => r.connection_id).length,
			distinct_connection_ids: new Set(records.map(r => r.connection_id).filter(Boolean)).size,
			records_with_explicit_redacted_state: records.filter(r => r.redacted !== null).length,
			records_redacted_yes: records.filter(r => r.redacted === 'true').length,
			records_with_withheld_body: records.filter(r => r.body_status === 'redacted').length,
		},
		coverage: {
			records_by_date_basis: tally(records, 'date_basis'),
			records_by_body_status: tally(records, 'body_status'),
			records_by_redacted_state: tally(records, 'redacted'),
			records_by_provenance_status: tally(records, 'provenance_status'),
			records_by_metadata_status: tally(records, 'metadata_status'),
			metadata_issue_codes: records.reduce((a, r) => {
				r.metadata_issues.forEach(c => { a[c] = (a[c] || 0) + 1; });
				return a;
			}, {}),
			wires_by_body_completeness: tally(observations, 'body_completeness'),
			wires_by_schema: observations.reduce((a, o) => {
				for (const s of String(o.schema_versions).split('|').filter(Boolean)) a[s] = (a[s] || 0) + 1;
				return a;
			}, {}),
			wires_by_namespace_basis: observations.reduce((a, o) => {
				for (const s of String(o.namespace_basises).split('|').filter(Boolean)) a[s] = (a[s] || 0) + 1;
				return a;
			}, {}),
		},
		contract: {
			discarded_rows: 0,
			inputs_modified: 0,
			evidence_classification: 'not_computed_by_part_a',
			unknown_means: 'not_recorded_by_the_source_artifact_not_absent',
			body_column_absent_is_not_body_absent: true,
			namespace_basis_means: 'outer_states_AgentServer/OuterGameProtocol_other_states_a_different_namespace_not_recorded_has_no_scope_column',
			non_outer_namespace_records_are_not_outer_protocol_evidence: true,
			// Increment 9I. A v1/v2 row has no recorded instant and no recorded connection, and the
			// intake says so instead of manufacturing either from a session join or an opcode pair.
			provenance_is_read_not_inferred: 'v1_v2_rows_keep_provenance_status_not_recorded',
			mapping_applied_is_never_recomputed_from_opcodes: true,
			inconsistent_rows_are_reported_and_left_as_recorded: true,
			timestamp_utc_is_never_a_deduplication_key: true,
			// Increment 9J (H-5). A withheld body is a decision the writer made, not a hole in the
			// instrument: it is a fourth body state, it never votes on truncation, and it can never
			// be read as proof that a layout was fully captured. Pre-v4 rows record no state at all,
			// so they are left blank instead of being promoted to "not redacted".
			redacted_body_is_a_fourth_state_not_absent_or_not_recorded: true,
			redacted_rows_never_satisfy_body_completeness: true,
			redaction_state_is_read_never_inferred: 'pre_v4_rows_leave_redacted_empty',
			no_sensitive_payload_is_reproduced_by_the_intake: true,
			body_payload_text_and_digest_are_not_published: true,
		},
	}, null, 1));

	const byDir = observations.reduce((a, o) => { a[o.direction] = (a[o.direction] || 0) + 1; return a; }, {});
	console.log(`capture_intake ${TOOL_VERSION}`);
	console.log(`inputs        : ${sources.length} file(s)${missing.length ? ', missing: ' + missing.map(m => m.kind).join(',') : ''}`);
	for (const [file, info] of Object.entries(parseInfo)) console.log(`  ${file} -> ${info.schema} (${info.accepted} accepted, ${info.rejected} rejected)`);
	console.log(`records       : ${records.length}`);
	console.log(`rejected kept : ${rejected.length} (never discarded)`);
	console.log(`wires observed: ${observations.length} (${Object.entries(byDir).map(([k, v]) => k + ':' + v).join(', ')})`);
	console.log(`body evidence : ${JSON.stringify(observations.reduce((a, o) => { a[o.body_completeness] = (a[o.body_completeness] || 0) + 1; return a; }, {}))}`);
	console.log(`provenance    : ${JSON.stringify(tally(records, 'provenance_status'))} recorded_utc=${records.filter(r => r.timestamp_utc).length} connection_ids=${new Set(records.map(r => r.connection_id).filter(Boolean)).size}`);
	console.log(`consistency   : ${JSON.stringify(tally(records, 'metadata_status'))} issues=${JSON.stringify(records.reduce((a, r) => { r.metadata_issues.forEach(c => { a[c] = (a[c] || 0) + 1; }); return a; }, {}))}`);
	console.log(`redaction     : ${JSON.stringify(tally(records, 'redacted'))} withheld_bodies=${records.filter(r => r.body_status === 'redacted').length}`);
	console.log(`read-only     : ${sources.length - violations.length}/${sources.length} inputs unchanged${violations.length ? ' (DRIFT: ' + violations.join(',') + ')' : ''}`);
	console.log(`sessions      : ${sessions.length} intercept / ${serverSessions.length} server process`);
	console.log(`out           : ${path.relative(ROOT, OUT).replace(/\\/g, '/')}`);
}

main();
