// Task 12 Increment 8 — Part B: offline evidence classification with strict promotion rules.
//
// Consumes the Part A intake inventory and, for every (direction, wire) it saw, computes how far
// the evidence genuinely reaches. Nothing is promoted past what the artifacts support, and the
// ceiling is always stated as a reason a reader can check.
//
// Inputs (all read-only):
//   * reports/Task12/evidence/opcode_observations.tsv + capture_records.json   (Part A output)
//   * AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs          (name manifest)
//   * AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs                     (logical enum)
//   * AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs           (curated claims)
//   * tools/trgame_client_opcodes.tsv                                           (CSV wire names)
//
// Hard rules enforced here:
//   1. A name match alone never exceeds NAME_MATCHED, however many sources agree on the name.
//   2. CAPTURE_CONFIRMED requires the wire to appear in a capture AND at least one captured body
//      to be provably complete. A wire whose bodies are always clipped stops at SOURCE_VERIFIED.
//   3. A capture taken while translation is disabled proves the value the server put on the wire,
//      not the mapping. TX rows with mapping_applied != true are therefore capped.
//   4. Contradiction is a finding, not a rank: one wire seen with several logicals, or claimed by
//      several manifest names for the same direction, is CONFLICT.
//   5. The engine never writes to the runtime. Admissions it marks eligible stay proposals.
//
// Usage: node tools/evidence_classify.js [--evidence reports/Task12/evidence]
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
// Increment 9C (DG-01 requirement 4): namespace identity and the inner-name rule are read from the
// single registry definition instead of being restated per tool.
const registry = require('./namespace_registry.js');

function arg(name, dflt) {
	const i = process.argv.indexOf('--' + name);
	return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : dflt;
}

const EVIDENCE = path.resolve(ROOT, arg('evidence', path.join('reports', 'Task12', 'evidence')));
const MANIFEST_CS = path.join('AgentServer', 'AgentServer.Structuring.Opcode', 'R187237OpcodeTable.cs');
const OPCODES_CS = path.join('AgentServer', 'AgentServer.Structuring.Opcode', 'Opcodes.cs');
const REGISTER_CS = path.join('AgentServer', 'AgentServer.Structuring.Opcode', 'LoginPathRegister.cs');
const NAME_TABLE = path.join('tools', 'trgame_client_opcodes.tsv');

const CLASS = { UNKNOWN: 0, NAME_MATCHED: 1, SOURCE_VERIFIED: 2, CAPTURE_CONFIRMED: 3, CONFLICT: 4 };
const CLASS_NAME = Object.keys(CLASS).reduce((a, k) => { a[CLASS[k]] = k; return a; }, {});
const MAX_RANK = CLASS.CAPTURE_CONFIRMED;

function read(file) {
	if (!fs.existsSync(file)) return null;
	return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
}

function readTsv(file) {
	const text = read(file);
	if (text === null) return null;
	const lines = text.split(/\r?\n/).filter(l => l !== '');
	const head = lines[0].split('\t');
	return lines.slice(1).map(l => {
		const cells = l.split('\t');
		const o = {};
		head.forEach((h, i) => { o[h] = cells[i] === undefined ? '' : cells[i]; });
		return o;
	});
}

// ---------------------------------------------------------------- reference inputs

function loadManifest(rel) {
	const text = read(path.resolve(ROOT, rel));
	if (text === null) return null;
	const entries = [];
	for (const m of text.matchAll(/new Entry\("([^"]+)",\s*(\d+),\s*(\d+)\)/g)) {
		entries.push({ name: m[1], raw: Number(m[2]), logical: Number(m[3]) });
	}
	return entries;
}

function loadEnumNames(rel) {
	const text = read(path.resolve(ROOT, rel));
	if (text === null) return null;
	const byValue = new Map();
	for (const m of text.matchAll(/^\s*(eServer_\w+)\s*=\s*(\d+)\s*[,;]\s*$/gm)) {
		const name = m[1];
		const value = Number(m[2]);
		if (!byValue.has(value)) byValue.set(value, new Set());
		byValue.get(value).add(name);
	}
	return byValue;
}

function loadNameTable(rel) {
	const text = read(path.resolve(ROOT, rel));
	if (text === null) return null;
	const byWire = new Map();
	for (const line of text.split(/\r?\n/).slice(1)) {
		const c = line.split('\t');
		if (c.length < 4 || !/^\d+$/.test(c[0])) continue;
		byWire.set(Number(c[0]), { name: c[1], evidence: c[3], candidates: c[4] || '' });
	}
	return byWire;
}

// The curated register is parsed only to reconcile it afterwards — the engine does not take its
// classifications as inputs, so a stale or optimistic register line shows up as a disagreement.
function loadRegister(rel) {
	const text = read(path.resolve(ROOT, rel));
	if (text === null) return null;
	const rows = [];
	const re = /(Rx|Tx)\((\d+),\s*(\d+),\s*"([^"]+)",\s*"([^"]+)",\s*EvidenceClass\.(\w+),\s*BodyStatus\.(\w+),\s*CollisionStatus\.(\w+)/g;
	for (const m of text.matchAll(re)) {
		rows.push({
			direction: m[1] === 'Rx' ? 'C->S' : 'S->C',
			wire: Number(m[2]),
			logical: Number(m[3]),
			name: m[4],
			evidence_ref: m[5],
			class: m[6],
			body: m[7],
			collision: m[8],
		});
	}
	return rows;
}

// ---------------------------------------------------------------- classification

// rank/ceiling are computed independently for each observation; the stricter of the two wins.
function classify(obs, refs) {
	const wire = Number(obs.wire_raw);
	const direction = obs.direction;
	const blockers = [];
	const needed = [];

	const observedLogicals = String(obs.logical_values || '').split('|').filter(Boolean).map(Number);
	const manifestForWire = refs.manifest.filter(e => e.raw === wire);
	const manifestByLogical = refs.manifest.filter(e => e.logical === wire);
	const csv = refs.names.get(wire);
	const enumNames = observedLogicals.map(v => ({ value: v, names: [...(refs.enum.get(v) || [])] }));

	const captureSupport = Number(obs.support_protocol_dump) + Number(obs.support_opcodes_seen) + Number(obs.support_intercept);
	const captureComplete = obs.body_completeness === 'complete_bodies_present' || obs.body_completeness === 'mixed_complete_and_truncated';
	const bodyAbsent = obs.body_completeness === 'body_explicitly_absent';

	let rank = CLASS.UNKNOWN;
	let ceiling = MAX_RANK;

	// Rule 1 — a name match alone is capped at NAME_MATCHED, but only while nothing has been
	// captured: capture evidence is what lifts a wire past it (rules 2 and 3 below).
	if (manifestForWire.length || csv) {
		rank = Math.max(rank, CLASS.NAME_MATCHED);
		if (captureSupport === 0) {
			ceiling = Math.min(ceiling, CLASS.NAME_MATCHED);
			blockers.push('no_capture_of_this_wire');
			needed.push('a capture in which this wire actually appears');
		}
	}

	// Rule 4 — contradiction checks come before any promotion.
	if (observedLogicals.length > 1) {
		blockers.push('wire_observed_with_multiple_logicals');
		needed.push('one logical per wire, or a per-session split of the capture');
	}
	if (manifestForWire.length > 1) {
		blockers.push('multiple_manifest_names_for_one_wire');
		needed.push('a disambiguating name source for this wire');
	}
	if (String(obs.logical_value_count) !== '' && Number(obs.logical_value_count) > 1) {
		blockers.push('logical_value_count_' + obs.logical_value_count);
	}
	const mappingSet = String(obs.mapping_applied || '').split('|').filter(Boolean);
	const mappingApplied = mappingSet.includes('true');
	const mappingStatedUnknown = mappingSet.length === 0 || mappingSet.every(v => v === 'unknown');

	// Rule 3 — with translation disabled the captured egress value says nothing about a mapping.
	if (direction === 'S->C' && !mappingApplied) {
		ceiling = Math.min(ceiling, CLASS.SOURCE_VERIFIED);
		blockers.push('tx_capture_taken_with_translation_disabled');
		needed.push('a capture made with EnableTxTranslation on, or source-level proof of the emitter value');
	}

	// Rule 2 — capture plus a provably complete body is what reaches CAPTURE_CONFIRMED.
	if (captureSupport > 0 && (rank === CLASS.NAME_MATCHED || rank === CLASS.UNKNOWN)) {
		rank = Math.max(rank, CLASS.SOURCE_VERIFIED);
	}
	if (captureSupport > 0) {
		if (captureComplete) rank = Math.max(rank, CLASS.CAPTURE_CONFIRMED);
		else if (obs.body_completeness === 'all_captured_bodies_truncated') {
			ceiling = Math.min(ceiling, CLASS.SOURCE_VERIFIED);
			blockers.push('every_captured_body_is_truncated');
			needed.push('a capture with ProtocolCaptureFullBody on so the body is not clipped');
		} else if (bodyAbsent) {
			blockers.push('no_body_captured_only_marker');
		} else {
			ceiling = Math.min(ceiling, CLASS.SOURCE_VERIFIED);
			blockers.push('truncation_unstated_by_capture_schema');
			needed.push('a v2 capture row that states pkt_len/cap_len/truncated');
		}
	}

	// Rule 5 — namespace attribution. A row whose scope column names a namespace other than
	// AgentServer/OuterGameProtocol is not evidence about the outer protocol, so it cannot lift a
	// wire to CAPTURE_CONFIRMED there. Rows from a schema with no scope column are 'not_recorded',
	// which is an absence of statement, not a contradiction — they are left to the other rules.
	const namespaceSet = String(obs.namespace_basises || '').split('|').filter(Boolean);
	const statesOuterNamespace = namespaceSet.includes('outer');
	if (namespaceSet.includes('other') && !statesOuterNamespace) {
		ceiling = Math.min(ceiling, CLASS.SOURCE_VERIFIED);
		blockers.push('captured_scope_is_not_the_outer_namespace');
		needed.push('a capture row whose scope states AgentServer/OuterGameProtocol');
	}

	if (mappingStatedUnknown) blockers.push('mapping_applied_not_stated_by_capture_schema');

	// Name consistency across the three independent name sources.
	const manifestNames = new Set(manifestForWire.map(e => e.name));
	const enumNameSet = new Set(enumNames.flatMap(e => e.names));
	let nameAgreement = 'none';
	if (manifestNames.size && csv && csv.name !== 'AMBIGUOUS') {
		const shared = [...manifestNames].filter(n => n === csv.name);
		nameAgreement = shared.length ? 'manifest_and_csv' : 'manifest_vs_csv_disagree';
		if (!shared.length) blockers.push('manifest_name_differs_from_csv_name_at_same_wire');
	} else if (csv && csv.name === 'AMBIGUOUS') {
		nameAgreement = 'csv_ambiguous';
		blockers.push('csv_wire_name_is_ambiguous');
	} else if (manifestNames.size && enumNameSet.size) {
		nameAgreement = [...manifestNames].some(n => enumNameSet.has(n)) ? 'manifest_and_enum' : 'manifest_vs_enum_disagree';
	}

	// RX reshuffle corroboration: capture shows wire -> logical, and the manifest pairs the SAME
	// name for that raw/logical. That is a functional pair, not a name match.
	const rxPairConfirmed = direction === 'C->S' && captureSupport > 0 && observedLogicals.length === 1
		&& manifestForWire.some(e => e.logical === observedLogicals[0]);
	// A manifest pair that the capture never exercised is the normal state while the gates are
	// off: the wire was seen, but always resolved to itself. Say so instead of leaving a silence.
	const manifestExpectsTranslation = manifestForWire.some(e => e.raw !== e.logical);
	if (manifestExpectsTranslation && !rxPairConfirmed) {
		blockers.push('manifest_pair_not_exercised_by_capture');
		needed.push('a capture made with EnableRxTranslation on so the resolved logical appears in the row');
	}

	// A CSV name belonging to an inner namespace (eRoom_*, RMProtocol) landing on an outer wire is
	// a name-collision signal, not corroboration: the number is shared by two protocol surfaces.
	// 9C: one rule, one place - tools/namespace_registry.js, the same module the catalog's registry
	// rows are parsed from. Same alternatives as before, so no verdict here moves.
	if (csv && registry.LEGACY_INNER_NAMESPACE.test(csv.name)) {
		blockers.push('csv_name_from_inner_namespace_at_outer_wire');
		needed.push('a source trace showing which surface actually emits this wire');
	}

	const finalRank = Math.min(rank, ceiling);
	const conflicted = blockers.some(b => b === 'wire_observed_with_multiple_logicals'
		|| b === 'multiple_manifest_names_for_one_wire'
		|| b === 'manifest_name_differs_from_csv_name_at_same_wire');
	// Identity is a property of the claimed pair, not of what an untranslated capture shows:
	// with the gates off every observed logical equals its wire, which would make a naive check
	// report every wire as an identity pair.
	const manifestAllIdentity = manifestForWire.length > 0 && manifestForWire.every(e => e.raw === e.logical);
	const pairSource = manifestForWire.length
		? (manifestAllIdentity ? 'manifest_identity' : 'manifest_non_identity')
		: (csv ? 'csv_only' : 'not_in_any_name_source');
	const nonIdentity = pairSource === 'manifest_non_identity';

	return {
		direction,
		wire_raw: wire,
		logical_values_observed: obs.logical_values,
		class: conflicted ? 'CONFLICT' : CLASS_NAME[finalRank],
		class_rank: conflicted ? CLASS.CONFLICT : finalRank,
		capture_support_protocol_dump: obs.support_protocol_dump,
		capture_support_opcodes_seen: obs.support_opcodes_seen,
		capture_support_intercept: obs.support_intercept,
		body_completeness: obs.body_completeness,
		namespace_basises: obs.namespace_basises || '',
		records_non_outer_namespace: obs.records_non_outer_namespace || 0,
		mapping_applied: obs.mapping_applied,
		pkt_len_distinct: obs.pkt_len_distinct,
		distinct_body_sha1: obs.distinct_body_sha1,
		schemas: obs.schema_versions,
		manifest_names: [...manifestNames].sort().join('|'),
		manifest_logicals_for_wire: manifestForWire.map(e => e.logical).sort((a, b) => a - b).join('|'),
		csv_name: csv ? csv.name : '',
		csv_name_evidence: csv ? csv.evidence : '',
		enum_names_at_observed_logical: [...enumNameSet].sort().join('|'),
		name_agreement: nameAgreement,
		rx_pair_confirmed_by_capture: rxPairConfirmed ? 'yes' : 'no',
		register_manifest_only: manifestByLogical.length ? manifestByLogical.map(e => e.name).join('|') : '',
		blockers: blockers.join('|'),
		next_evidence_needed: needed.join(' + '),
		admission_eligible: !conflicted && finalRank === CLASS.CAPTURE_CONFIRMED && rxPairConfirmed && nonIdentity ? 'yes' : 'no',
		pair_source: pairSource,
		identity_pair_no_translation_needed: manifestForWire.length ? (manifestAllIdentity ? 'yes' : 'no') : 'unknown',
		limitations: obs.limitations,
		example_record_ids: obs.example_record_ids,
	};
}

// ---------------------------------------------------------------- register reconciliation

const CLASS_RANK_FROM_NAME = { NameMatched: 1, SourceVerified: 2, CaptureConfirmed: 3, Conflict: 4, Unknown: 0 };

function reconcile(registerRows, classified) {
	const byKey = new Map(classified.map(c => [c.direction + '\t' + c.wire_raw, c]));
	const out = [];
	for (const row of registerRows) {
		const key = row.direction + '\t' + row.wire;
		const c = byKey.get(key);
		let verdict;
		if (!c) verdict = 'register_claim_has_no_capture_row';
		else {
			const claimRank = CLASS_RANK_FROM_NAME[row.class] === undefined ? -1 : CLASS_RANK_FROM_NAME[row.class];
			const observed = String(c.logical_values_observed || '').split('|').filter(Boolean);
			const mappingExercised = String(c.mapping_applied || '').split('|').includes('true');
			const bodyOnly = /every_captured_body_is_truncated|truncation_unstated_by_capture_schema/.test(c.blockers);

			if (row.class === 'Conflict') {
				verdict = c.class === 'CONFLICT' ? 'agree_conflict' : 'register_conflict_not_reproducible_from_capture';
			} else if (observed.length && !observed.includes(String(row.logical)) && !mappingExercised) {
				// With translation disabled the capture always writes logical == wire, so it can
				// neither confirm nor refute a reshuffled target: that is not a contradiction.
				verdict = 'register_logical_not_exercised_by_capture';
			} else if (observed.length && !observed.includes(String(row.logical))) {
				verdict = 'logical_disagrees';
			} else if (claimRank > c.class_rank) {
				verdict = bodyOnly && claimRank === CLASS.CAPTURE_CONFIRMED && c.class_rank === CLASS.SOURCE_VERIFIED
					? 'register_ahead_engine_body_proof_missing_only'
					: 'register_ahead_of_engine';
			} else if (claimRank < c.class_rank) verdict = 'engine_ahead_of_register';
			else verdict = 'agree';
		}
		out.push({
			direction: row.direction,
			wire_raw: row.wire,
			register_logical: row.logical,
			register_name: row.name,
			register_class: row.class,
			register_body: row.body,
			register_collision: row.collision,
			register_evidence_ref: row.evidence_ref,
			engine_class: c ? c.class : '',
			engine_logical_values: c ? c.logical_values_observed : '',
			engine_mapping_applied: c ? c.mapping_applied : '',
			engine_admission_eligible: c ? c.admission_eligible : '',
			engine_blockers: c ? c.blockers : '',
			verdict,
		});
	}
	return out;
}

// ---------------------------------------------------------------- outstanding-evidence ledger

function outstanding(classified, manifest, register) {
	const rows = [];
	const seen = new Set(classified.map(c => c.direction + '\t' + c.wire_raw));
	// The register names the login/lobby surface, so a manifest pair whose wire or name appears
	// there is actionable now; everything else is backlog and is labelled as such instead of
	// being dumped in the same undifferentiated pile.
	const registerWires = new Set((register || []).map(r => r.direction + '\t' + r.wire));
	const registerLogical = new Set((register || []).map(r => r.direction + '\t' + r.logical));
	const registerNames = new Set((register || []).map(r => r.name.split('=>').pop().trim()));

	for (const e of manifest) {
		if (e.raw === e.logical) continue; // identity pairs need no translation and no proof
		for (const dir of ['C->S', 'S->C']) {
			if (seen.has(dir + '\t' + e.raw)) continue;
			const inScope = registerWires.has(dir + '\t' + e.raw)
				|| registerLogical.has(dir + '\t' + e.logical)
				|| registerNames.has(e.name);
			rows.push({
				priority: inScope ? 'login_surface_scope' : 'manifest_backlog',
				scope: dir,
				item: e.raw + ' -> ' + e.logical + ' (' + e.name + ')',
				kind: 'manifest_pair_never_captured',
				why_it_matters: 'the translation cannot be admitted without seeing this pair on the wire',
			});
		}
	}
	for (const c of classified) {
		if (c.body_completeness === 'all_captured_bodies_truncated') {
			rows.push({
				priority: 'login_surface_scope',
				scope: c.direction,
				item: c.wire_raw + ' ' + (c.manifest_names || c.csv_name || '(unnamed)'),
				kind: 'captured_body_always_clipped',
				why_it_matters: 'a clipped body cannot prove a layout, so BodyVerified is unreachable',
			});
		}
		if (c.class === 'CONFLICT') {
			rows.push({
				priority: 'login_surface_scope',
				scope: c.direction,
				item: c.wire_raw + ' [' + c.blockers + ']',
				kind: 'contradiction_to_resolve',
				why_it_matters: 'contradicting sources must be settled before anything is admitted',
			});
		}
	}
	rows.sort((a, b) => (a.priority === b.priority ? 0 : a.priority === 'login_surface_scope' ? -1 : 1));
	return rows;
}

// ---------------------------------------------------------------- output

function tsv(rows, columns) {
	const esc = v => String(v === undefined || v === null ? '' : v).replace(/[\t\r\n]/g, ' ');
	return [columns.join('\t'), ...rows.map(r => columns.map(c => esc(r[c])).join('\t'))].join('\r\n') + '\r\n';
}

const CLASS_COLUMNS = [
	'direction', 'wire_raw', 'logical_values_observed', 'class', 'class_rank', 'admission_eligible',
	'identity_pair_no_translation_needed', 'pair_source',
	'capture_support_protocol_dump', 'capture_support_opcodes_seen', 'capture_support_intercept',
	'body_completeness', 'namespace_basises', 'records_non_outer_namespace',
	'mapping_applied', 'pkt_len_distinct', 'distinct_body_sha1', 'schemas',
	'manifest_names', 'manifest_logicals_for_wire', 'csv_name', 'csv_name_evidence',
	'enum_names_at_observed_logical', 'name_agreement', 'rx_pair_confirmed_by_capture',
	'register_manifest_only', 'blockers', 'next_evidence_needed', 'limitations', 'example_record_ids',
];

const RECON_COLUMNS = [
	'direction', 'wire_raw', 'register_logical', 'register_name', 'register_class', 'register_body',
	'register_collision', 'engine_class', 'engine_logical_values', 'engine_mapping_applied',
	'engine_admission_eligible',
	'engine_blockers', 'verdict', 'register_evidence_ref',
];

function main() {
	const observations = readTsv(path.join(EVIDENCE, 'opcode_observations.tsv'));
	if (!observations) {
		console.error('Part A output not found: run node tools/capture_intake.js first '
			+ '(expected ' + path.join(EVIDENCE, 'opcode_observations.tsv') + ')');
		process.exitCode = 2;
		return;
	}
	const manifest = loadManifest(MANIFEST_CS) || [];
	const enumByName = loadEnumNames(OPCODES_CS) || new Map();
	const names = loadNameTable(NAME_TABLE) || new Map();
	const register = loadRegister(REGISTER_CS);
	const refs = { manifest, enum: enumByName, names };

	const classified = observations.map(o => classify(o, refs));

	const counts = classified.reduce((a, c) => { a[c.class] = (a[c.class] || 0) + 1; return a; }, {});
	const eligible = classified.filter(c => c.admission_eligible === 'yes');
	const recon = register ? reconcile(register, classified) : null;
	const reconCounts = recon
		? recon.reduce((a, r) => { a[r.verdict] = (a[r.verdict] || 0) + 1; return a; }, {})
		: null;
	const ledger = outstanding(classified, manifest, register);

	const write = (name, text) => fs.writeFileSync(path.join(EVIDENCE, name), text, 'utf8');
	write('evidence_classification.tsv', tsv(classified, CLASS_COLUMNS));
	write('outstanding_evidence.tsv', tsv(ledger, ['priority', 'scope', 'item', 'kind', 'why_it_matters']));
	if (recon) write('register_reconciliation.tsv', tsv(recon, RECON_COLUMNS));

	write('promotion_summary.json', JSON.stringify({
		source: 'Part A intake inventory + manifest + CSV name table + client enum',
		runtime_modified: false,
		gates_touched: false,
		classes_assigned: counts,
		admission_eligible_count: eligible.length,
		admission_eligible: eligible.map(c => ({
			direction: c.direction, wire_raw: c.wire_raw,
			logical: c.logical_values_observed, name: c.manifest_names || c.csv_name,
		})),
		rules: [
			'name agreement alone never exceeds NAME_MATCHED',
			'CAPTURE_CONFIRMED needs the wire in a capture plus one provably complete body',
			'tx captures taken while translation is off are capped at SOURCE_VERIFIED',
			'contradicting sources are CONFLICT, not a higher rank',
			'nothing here is written into the runtime approval lists',
		],
		reference_inputs: {
			manifest_entries: manifest.length,
			name_table_wires: names.size,
			enum_values: enumByName.size,
			register_rows: register ? register.length : 0,
		},
		outstanding_ledger: ledger.reduce((a, r) => { a[r.priority] = (a[r.priority] || 0) + 1; return a; }, {}),
	}, null, 1));

	console.log('evidence_classify');
	console.log(`observations    : ${classified.length}`);
	console.log(`classes         : ${JSON.stringify(counts)}`);
	console.log(`eligible        : ${eligible.length} (proposal only; runtime untouched)`);
	if (recon) console.log(`register recon  : ${recon.length} claim(s) ${JSON.stringify(reconCounts)}`);
	console.log(`outstanding     : ${ledger.length} item(s) `
		+ JSON.stringify(ledger.reduce((a, r) => { a[r.priority] = (a[r.priority] || 0) + 1; return a; }, {})));
	console.log(`out             : ${path.relative(ROOT, EVIDENCE).replace(/\\/g, '/')}`);
}

module.exports = { classify, reconcile, CLASS, loadManifest, loadEnumNames, loadNameTable };

if (require.main === module) main();
