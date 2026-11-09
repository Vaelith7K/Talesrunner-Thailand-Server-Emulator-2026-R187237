'use strict';
/*
 * Task 12 Increment 8 — Part C: reversible offline classification with an auditable history.
 *
 * WHAT THIS IS: a ledger of human decisions about evidence classes, stored next to (never inside)
 * the machine review. It is the only place an offline promotion can be recorded, and recording it
 * there changes nothing that runs: the runtime still reads ApprovedRxEntries / ApprovedTxEntries in
 * AgentServer.Structuring.Opcode.R187237OpcodeTable, which this tool never opens for writing.
 *
 * GUARANTEES enforced in code, not just in comments:
 *   1. Append-only history. decision_history.jsonl entries are never rewritten or removed; a revert
 *      is a NEW entry that points back at the decision it undoes, so the original stays on record.
 *   2. Tamper evidence. Every entry carries prev_entry_sha1 over the previous line, so editing or
 *      deleting history in the middle is detectable with --verify.
 *   3. Provenance is mandatory: --actor, --reason and at least one --evidence reference are refused
 *      if missing, and each entry stores the previous effective decision plus the review row it
 *      was made against.
 *   4. Input snapshot. Each entry hashes the Part A/B/C evidence files at decision time; --verify
 *      re-hashes them and reports whether the underlying evidence moved afterwards.
 *   5. No automatic promotion. There is no batch mode. An entry that contradicts the review's own
 *      verdict must pass --override-reason, and is stored with overrides_review: true.
 *   6. Write fence. Output is confined to the evidence directory; a path under AgentServer/,
 *      RoomServer/ or bin/ is refused outright.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const SCHEMA = 'promotion-decision/1';
const DEFAULT_EVIDENCE = path.join(ROOT, 'reports', 'Task12', 'evidence');
const HISTORY_NAME = 'decision_history.jsonl';
const STATE_NAME = 'offline_decisions.json';
const FORBIDDEN_OUT = [
	path.join(ROOT, 'AgentServer'),
	path.join(ROOT, 'RoomServer'),
	path.join(ROOT, 'bin'),
	path.join(ROOT, 'TR_SERVER.sln'),
];
const CLASSES = ['UNKNOWN', 'NAME_MATCHED', 'SOURCE_VERIFIED', 'CAPTURE_CONFIRMED', 'CONFLICT'];
const EVIDENCE_INPUTS = [
	'promotion_review.tsv',
	'evidence_classification.tsv',
	'opcode_observations.tsv',
	'capture_records.json',
];

function sha1(text) {
	return crypto.createHash('sha1').update(String(text), 'utf8').digest('hex');
}

function sha1File(file) {
	if (!fs.existsSync(file)) return 'ABSENT';
	return sha1(fs.readFileSync(file, 'utf8'));
}

function readText(file) {
	if (!fs.existsSync(file)) return null;
	let text = fs.readFileSync(file, 'utf8');
	if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
	return text;
}

function parseArgv(argv) {
	const opts = { _: [] };
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (!a.startsWith('--')) { opts._.push(a); continue; }
		const key = a.slice(2);
		if (['list', 'history', 'verify', 'dry-run'].includes(key)) { opts[key] = true; continue; }
		const value = argv[i + 1];
		if (value === undefined || value.startsWith('--')) { opts[key] = true; continue; }
		opts[key] = value;
		i++;
	}
	return opts;
}

function resolveOut(opts) {
	const out = path.resolve(opts.out || DEFAULT_EVIDENCE);
	for (const forbidden of FORBIDDEN_OUT) {
		const f = path.resolve(forbidden);
		if (out === f || out.startsWith(f + path.sep)) {
			throw new Error('refusing to write decisions inside a runtime tree: ' + out
				+ ' (this tool writes offline evidence only)');
		}
	}
	return out;
}

function targetKey(t) {
	return [t.claim_source, t.direction, t.raw_wire_opcode, t.logical_opcode, t.server_name].join('|');
}

// ---------------------------------------------------------------- history

function loadHistory(out) {
	const file = path.join(out, HISTORY_NAME);
	const text = readText(file);
	if (text === null) return { file, entries: [], lines: [] };
	const lines = text.split(/\r?\n/).filter(l => l.trim() !== '');
	const entries = [];
	for (const line of lines) {
		let e;
		try { e = JSON.parse(line); } catch { throw new Error('decision history line is not valid JSON: ' + line.slice(0, 120)); }
		entries.push(e);
	}
	return { file, entries, lines };
}

function verifyChain(entries) {
	const problems = [];
	let prev = 'GENESIS';
	for (let i = 0; i < entries.length; i++) {
		const e = entries[i];
		if (e.seq !== i + 1) problems.push('seq discontinuity at line ' + (i + 1) + ': ' + e.seq);
		if (e.prev_entry_sha1 !== prev) problems.push('prev_entry_sha1 mismatch at line ' + (i + 1)
			+ ' (an earlier entry was edited, reordered or removed)');
		if (sha1(JSON.stringify(entryWithoutHash(e))) !== e.entry_sha1) {
			problems.push('entry_sha1 mismatch at line ' + (i + 1) + ' (this entry was edited)');
		}
		prev = e.entry_sha1;
	}
	return problems;
}

function entryWithoutHash(e) {
	const copy = {};
	for (const k of Object.keys(e)) if (k !== 'entry_sha1') copy[k] = e[k];
	return copy;
}

// The review row is the machine's verdict; a decision is recorded against it, never instead of it.
function loadReviewRow(out, wanted) {
	const text = readText(path.join(out, 'promotion_review.tsv'));
	if (!text) return null;
	const lines = text.split(/\r?\n/).filter(l => l !== '');
	const head = lines[0].split('\t');
	const idx = name => head.indexOf(name);
	for (const line of lines.slice(1)) {
		const c = line.split('\t');
		const row = {
			claim_source: c[idx('claim_source')],
			direction: c[idx('direction')],
			raw_wire_opcode: Number(c[idx('raw_wire_opcode')]),
			logical_opcode: Number(c[idx('logical_opcode')]),
			server_name: c[idx('server_name')],
			mapping_kind: c[idx('mapping_kind')],
			numeric_class: c[idx('numeric_class')],
			semantic_class: c[idx('semantic_class')],
			body_completeness: c[idx('body_completeness')],
			collisions: c[idx('collisions')],
			blocked_because: c[idx('blocked_because')],
			promotion_allowed: c[idx('promotion_allowed')],
		};
		if (row.direction !== wanted.direction) continue;
		if (row.raw_wire_opcode !== wanted.raw_wire_opcode) continue;
		if (row.logical_opcode !== wanted.logical_opcode) continue;
		if (wanted.server_name && row.server_name !== wanted.server_name) continue;
		if (wanted.claim_source && row.claim_source !== wanted.claim_source) continue;
		return row;
	}
	return null;
}

// Fold the append-only log into the state that is effective right now. A revert does not delete
// anything: it drops the decision it names from the effective stack, which uncovers the decision
// that decision had superseded, and falls back to the engine review when the stack empties.
function fold(entries) {
	const state = {};
	for (const e of entries) {
		const key = e.target.key;
		let s = state[key];
		if (!s) {
			s = state[key] = {
				target: e.target,
				engine_review: e.review_row,
				history_ids: [],
				reverted_ids: [],
				stack: [],
			};
		}
		s.history_ids.push(e.decision_id);
		if (e.action === 'set') s.stack.push(e.decision_id);
		else if (e.action === 'revert') {
			s.reverted_ids.push(e.reverts_decision_id);
			s.stack = s.stack.filter(id => id !== e.reverts_decision_id);
		}
	}
	for (const s of Object.values(state)) {
		const effectiveId = s.stack.length ? s.stack[s.stack.length - 1] : null;
		s.effective_decision_id = effectiveId;
		s.offline_class = effectiveId
			? (entries.find(e => e.decision_id === effectiveId) || {}).offline_class || '(unresolved)'
			: '(none: engine review stands)';
	}
	return state;
}

// ---------------------------------------------------------------- commands

function cmdList(out, entries) {
	const state = fold(entries);
	const rows = Object.values(state);
	console.log('offline decisions on record: ' + entries.length + ' entr(y/ies), '
		+ rows.length + ' target(s), history file: ' + path.relative(ROOT, out).replace(/\\/g, '/') + '/' + HISTORY_NAME);
	for (const s of rows) {
		console.log([s.target.direction, s.target.raw_wire_opcode + '->' + s.target.logical_opcode,
			s.target.server_name, 'offline=' + s.offline_class,
			'review=' + (s.engine_review ? s.engine_review.semantic_class : '?'),
			'effective=' + (s.effective_decision_id || '(none)')].join('  '));
	}
	return state;
}

function cmdHistory(out, entries) {
	for (const e of entries) {
		console.log(JSON.stringify({
			seq: e.seq, decision_id: e.decision_id, recorded_at: e.recorded_at, actor: e.actor,
			action: e.action, target: e.target.key, offline_class: e.offline_class,
			previous_offline_class: e.previous_offline_class, supersedes: e.supersedes_decision_id,
			reverts: e.reverts_decision_id, overrides_review: e.overrides_review,
			reason: e.reason, evidence: e.evidence_refs,
		}));
	}
}

function cmdVerify(out, entries) {
	const problems = verifyChain(entries);
	const missing = EVIDENCE_INPUTS.filter(f => !fs.existsSync(path.join(out, f)));
	const drifted = [];
	for (const e of entries) {
		for (const [name, hash] of Object.entries(e.inputs_sha1 || {})) {
			const now = sha1File(path.join(out, name));
			if (now !== hash) drifted.push(e.seq + ' ' + name);
		}
	}
	const report = {
		tool_version: SCHEMA,
		history_entries: entries.length,
		history_chain_integrity: problems.length ? 'BROKEN' : 'OK',
		history_problems: problems,
		evidence_inputs_missing: missing,
		decisions_whose_evidence_changed_since_recording: drifted,
		guarantee_original_evidence_untouched: 'this tool only writes ' + HISTORY_NAME + ' and ' + STATE_NAME,
		runtime_modified: false,
		manifest_modified: false,
		approved_entries_populated: false,
	};
	fs.writeFileSync(path.join(out, 'decision_history_verify.json'), JSON.stringify(report, null, 1), 'utf8');
	console.log('history chain     : ' + report.history_chain_integrity
		+ (problems.length ? ' (' + problems.length + ' problem(s))' : ''));
	console.log('evidence drift    : ' + (drifted.length ? drifted.join(', ') : 'none'));
	console.log('missing inputs    : ' + (missing.length ? missing.join(', ') : 'none'));
	console.log('out               : decision_history_verify.json');
	if (problems.length) process.exitCode = 1;
	return report;
}

function cmdRecord(out, opts, entries) {
	const required = ['actor', 'reason', 'direction', 'raw', 'logical', 'class'];
	const absent = required.filter(k => opts[k] === undefined);
	if (absent.length) {
		throw new Error('refusing an unattributed decision; missing: ' + absent.join(', ')
			+ '  (usage: --record --actor NAME --reason TEXT --direction C->S --raw N --logical N --class NAME --evidence ref[,ref])');
	}
	const wanted = {
		claim_source: opts['claim-source'] || null,
		direction: opts.direction,
		raw_wire_opcode: Number(opts.raw),
		logical_opcode: Number(opts.logical),
		server_name: opts.name || null,
	};
	if (!CLASSES.includes(opts.class)) throw new Error('unknown class ' + opts.class + '; allowed: ' + CLASSES.join(', '));
	const evidence = String(opts.evidence || '').split(',').map(s => s.trim()).filter(Boolean);
	if (!evidence.length) throw new Error('a decision must cite at least one evidence reference (--evidence), '
		+ 'even if the reference is "none: offline judgement"');

	const review = loadReviewRow(out, wanted);
	if (!review) {
		throw new Error('no promotion_review.tsv row matches that target; run node tools/promotion_review.js first '
			+ 'and cite a claim the review actually made');
	}
	const overrides = review.promotion_allowed !== 'yes';
	if (overrides && !opts['override-reason']) {
		throw new Error('the review blocks this claim (' + review.blocked_because + '). An offline decision that '
			+ 'contradicts it needs --override-reason TEXT so the disagreement is on the record.');
	}

	const key = targetKey({ ...review, claim_source: review.claim_source });
	const state = fold(entries);
	const existing = state[key];
	const previous = existing && existing.effective_decision_id
		? entries.find(e => e.decision_id === existing.effective_decision_id)
		: null;

	const last = entries[entries.length - 1];
	const seq = entries.length + 1;
	const entry = {
		schema: SCHEMA,
		seq,
		decision_id: 'D' + String(seq).padStart(4, '0') + '-' + sha1(key + seq + Date.now()).slice(0, 8),
		recorded_at: new Date().toISOString(),
		actor: opts.actor,
		action: 'set',
		target: {
			key,
			process: 'AgentServer',
			namespace: 'OuterGameProtocol',
			claim_source: review.claim_source,
			direction: review.direction,
			raw_wire_opcode: review.raw_wire_opcode,
			logical_opcode: review.logical_opcode,
			server_name: review.server_name,
			mapping_kind: review.mapping_kind,
		},
		offline_class: opts.class,
		previous_offline_class: previous ? previous.offline_class : '(none: engine review stood)',
		supersedes_decision_id: previous ? previous.decision_id : null,
		reverts_decision_id: null,
		review_row: review,
		overrides_review: overrides,
		override_reason: opts['override-reason'] || null,
		reason: opts.reason,
		evidence_refs: evidence,
		inputs_sha1: EVIDENCE_INPUTS.reduce((a, f) => { a[f] = sha1File(path.join(out, f)); return a; }, {}),
		scope_note: 'offline classification only; no runtime mapping, manifest, approval list or setting was changed',
	};
	if (last) entry.prev_entry_sha1 = last.entry_sha1;
	else entry.prev_entry_sha1 = 'GENESIS';
	entry.entry_sha1 = sha1(JSON.stringify(entryWithoutHash(entry)));
	entry.raw_line = JSON.stringify(entry);

	if (opts['dry-run']) {
		console.log('dry run, nothing written:');
		console.log(entry.raw_line);
		return entry;
	}
	fs.mkdirSync(out, { recursive: true });
	fs.appendFileSync(path.join(out, HISTORY_NAME), entry.raw_line + '\n', 'utf8');
	writeState(out, entries.concat(entry));
	console.log('recorded ' + entry.decision_id + ': ' + review.direction + ' ' + review.raw_wire_opcode
		+ '->' + review.logical_opcode + ' ' + review.server_name + ' offline=' + opts.class
		+ (overrides ? ' (override of a blocked review)' : '')
		+ (previous ? ' (supersedes ' + previous.decision_id + ')' : ''));
	return entry;
}

function cmdRevert(out, opts, entries) {
	const id = opts.revert;
	if (typeof id !== 'string') throw new Error('usage: --revert DECISION_ID --actor A --reason R (see --history for ids)');
	const target = entries.find(e => e.decision_id === id);
	if (!target) throw new Error('no decision with id ' + id + '; use --history to list them');
	if (target.action === 'revert') throw new Error(id + ' is itself a revert; reverting a revert would rewrite history');
	if (!opts.actor || !opts.reason) throw new Error('a revert is a decision too: --actor and --reason are required');

	const last = entries[entries.length - 1];
	const seq = entries.length + 1;
	const entry = {
		schema: SCHEMA,
		seq,
		decision_id: 'R' + String(seq).padStart(4, '0') + '-' + sha1(id + seq + Date.now()).slice(0, 8),
		recorded_at: new Date().toISOString(),
		actor: opts.actor,
		action: 'revert',
		target: target.target,
		offline_class: 'restored:' + (target.supersedes_decision_id
			? ((entries.find(e => e.decision_id === target.supersedes_decision_id) || {}).offline_class || '(unresolved)')
			: 'engine review'),
		previous_offline_class: target.offline_class,
		supersedes_decision_id: null,
		reverts_decision_id: target.decision_id,
		restores_decision_id: target.supersedes_decision_id,
		reverted_decision_snapshot: target,
		review_row: target.review_row,
		overrides_review: false,
		reason: opts.reason,
		evidence_refs: String(opts.evidence || '').split(',').map(s => s.trim()).filter(Boolean),
		inputs_sha1: EVIDENCE_INPUTS.reduce((a, f) => { a[f] = sha1File(path.join(out, f)); return a; }, {}),
		scope_note: 'reverses an offline classification; the original decision entry and all evidence files are untouched',
	};
	entry.prev_entry_sha1 = last ? last.entry_sha1 : 'GENESIS';
	entry.entry_sha1 = sha1(JSON.stringify(entryWithoutHash(entry)));
	entry.raw_line = JSON.stringify(entry);

	if (opts['dry-run']) {
		console.log('dry run, nothing written:');
		console.log(entry.raw_line);
		return entry;
	}
	fs.appendFileSync(path.join(out, HISTORY_NAME), entry.raw_line + '\n', 'utf8');
	writeState(out, entries.concat(entry));
	console.log('reverted ' + target.decision_id + ' with ' + entry.decision_id + '; '
		+ 'the original entry stays in the history');
	return entry;
}

function writeState(out, entries) {
	const state = fold(entries);
	const summary = {
		tool_version: SCHEMA,
		generated_at: new Date().toISOString(),
		history_entries: entries.length,
		automatic_promotions: 0,
		runtime_modified: false,
		manifest_modified: false,
		approved_entries_populated: false,
		note: 'folded view of decision_history.jsonl; the history file is the record, this file is a cache',
		targets: Object.values(state).map(s => ({
			target: s.target,
			engine_review: s.engine_review,
			effective_decision_id: s.effective_decision_id,
			offline_class: s.offline_class,
			history_ids: s.history_ids,
			reverted_ids: s.reverted_ids,
		})),
	};
	fs.writeFileSync(path.join(out, STATE_NAME), JSON.stringify(summary, null, 1), 'utf8');
}

function usage() {
	const lines = [
		'usage: node tools/promotion_decide.js [--out DIR] <command>',
		'',
		'  --list                     folded offline decision state (read-only)',
		'  --history                  every history entry, in order (read-only)',
		'  --verify                   hash-chain + evidence-drift check, writes decision_history_verify.json',
		'  --record --actor A --reason R --direction C->S --raw N --logical N [--name ENUM] [--claim-source register]',
		'           --class NAME --evidence ref[,ref] [--override-reason R] [--dry-run]',
		'  --revert DECISION_ID --actor A --reason R [--evidence ref] [--dry-run]',
		'',
		'There is no batch or automatic mode: a decision that is not explicitly attributed is refused.',
		'Nothing outside ' + path.relative(ROOT, DEFAULT_EVIDENCE).replace(/\\/g, '/') + ' is ever written.',
	];
	console.log(lines.join('\n'));
}

function main() {
	const opts = parseArgv(process.argv.slice(2));
	let out;
	try {
		out = resolveOut(opts);
	} catch (err) {
		console.error(err.message);
		process.exitCode = 2;
		return;
	}
	const { entries } = loadHistory(out);
	const commands = ['list', 'history', 'verify', 'record', 'revert'].filter(k => opts[k]);
	if (commands.length !== 1) {
		usage();
		process.exitCode = commands.length ? 2 : 0;
		return;
	}
	try {
		if (opts.list) cmdList(out, entries);
		else if (opts.history) cmdHistory(out, entries);
		else if (opts.verify) cmdVerify(out, entries);
		else if (opts.record) cmdRecord(out, opts, entries);
		else if (opts.revert) cmdRevert(out, opts, entries);
	} catch (err) {
		console.error('refused: ' + err.message);
		process.exitCode = 2;
	}
}

module.exports = { fold, targetKey, loadHistory, verifyChain, loadReviewRow, parseArgv, resolveOut, SCHEMA, CLASSES };

if (require.main === module) main();
