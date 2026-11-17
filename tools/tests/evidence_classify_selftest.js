// Task 12 Increment 8 — Part B self-test.
//
// classify() is exercised with injected reference tables so each promotion rule is checked
// against a controlled input, independently of whatever capture artifacts happen to be on disk.
// A second group of checks then runs the real tool end-to-end if a Part A inventory exists.
//
// Usage: node tools/tests/evidence_classify_selftest.js
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const { classify, reconcile, CLASS } = require(path.join(ROOT, 'tools', 'evidence_classify.js'));

const obs = over => Object.assign({
	direction: 'C->S', wire_raw: '1800', logical_values: '1800', logical_value_count: '1',
	support_protocol_dump: '1', support_opcodes_seen: '1', support_intercept: '1',
	body_completeness: 'complete_bodies_present', mapping_applied: 'false', pkt_len_distinct: '1',
	distinct_body_sha1: '1', schema_versions: 'dump-v1', limitations: '',
	manifest_names: '', csv_name: '', example_record_ids: 'x',
}, over);

function refs(extra) {
	return Object.assign({
		manifest: [{ name: 'eServer_GET_AVATAR_REQ', raw: 1800, logical: 1203 }],
		enum: new Map([[1203, ['eServer_GET_AVATAR_REQ']]]),
		names: new Map([[1800, { name: 'eServer_GET_AVATAR_REQ', evidence: 'CSV_UNIQUE', candidates: '' }]]),
	}, extra || {});
}

const checks = [];
const check = (name, fn) => {
	try { fn(); checks.push(['PASS', name]); } catch (e) { checks.push(['FAIL', name + ' -> ' + e.message]); }
};
// A fact the run measured, reported alongside the verdicts so the acceptance log carries the number.
const measure = text => checks.push(['MEAS', text]);

check('rule 1: name agreement without capture never exceeds NAME_MATCHED', () => {
	const c = classify(obs({ support_protocol_dump: '0', support_opcodes_seen: '0', support_intercept: '0' }), refs());
	assert.strictEqual(c.class, 'NAME_MATCHED');
	assert.ok(/no_capture_of_this_wire/.test(c.blockers));
	assert.strictEqual(c.admission_eligible, 'no');
});

check('rule 2: capture with a clipped body stops below CAPTURE_CONFIRMED', () => {
	const c = classify(obs({ body_completeness: 'all_captured_bodies_truncated' }), refs());
	assert.strictEqual(c.class, 'SOURCE_VERIFIED');
	assert.ok(/every_captured_body_is_truncated/.test(c.blockers));
	assert.ok(/ProtocolCaptureFullBody/.test(c.next_evidence_needed));
});

check('rule 2: capture with a complete body reaches CAPTURE_CONFIRMED', () => {
	const c = classify(obs({}), refs());
	assert.strictEqual(c.class, 'CAPTURE_CONFIRMED');
	assert.strictEqual(c.class_rank, CLASS.CAPTURE_CONFIRMED);
});

check('rule 2: a v1 schema that never states truncation is capped and says so', () => {
	const c = classify(obs({ body_completeness: 'truncation_unstated' }), refs());
	assert.strictEqual(c.class, 'SOURCE_VERIFIED');
	assert.ok(/truncation_unstated_by_capture_schema/.test(c.blockers));
});

check('rule 3: S->C captured while translation is off cannot confirm a mapping', () => {
	const c = classify(obs({ direction: 'S->C', mapping_applied: 'false' }), refs());
	assert.ok(/tx_capture_taken_with_translation_disabled/.test(c.blockers));
	assert.strictEqual(c.class, 'SOURCE_VERIFIED', 'must not claim the mapping');
});

check('rule 3: S->C with mapping_applied=true is allowed to reach the top class', () => {
	const c = classify(obs({ direction: 'S->C', mapping_applied: 'true' }), refs());
	assert.strictEqual(c.class, 'CAPTURE_CONFIRMED');
});

check('rule 4: one wire observed under several logicals is CONFLICT, not a higher rank', () => {
	const c = classify(obs({ logical_values: '1203|1800', logical_value_count: '2' }), refs());
	assert.strictEqual(c.class, 'CONFLICT');
	assert.ok(/wire_observed_with_multiple_logicals/.test(c.blockers));
});

check('rule 4: manifest and CSV disagreeing on the name at one wire is CONFLICT', () => {
	const c = classify(obs({}), refs({
		names: new Map([[1800, { name: 'eServer_SOMETHING_ELSE', evidence: 'CSV_UNIQUE', candidates: '' }]]),
	}));
	assert.strictEqual(c.class, 'CONFLICT');
	assert.strictEqual(c.name_agreement, 'manifest_vs_csv_disagree');
});

check('an ambiguous CSV wire name is recorded as a blocker, not resolved', () => {
	const c = classify(obs({}), refs({
		names: new Map([[1800, { name: 'AMBIGUOUS', evidence: 'CSV_CONFLICT_NAMES', candidates: 'A|B' }]]),
	}));
	assert.ok(/csv_wire_name_is_ambiguous/.test(c.blockers));
});

check('inner-namespace CSV name on an outer wire is flagged as a collision signal', () => {
	const c = classify(obs({}), refs({
		manifest: [],
		names: new Map([[1800, { name: 'eRoom_STEPPED_MY_BIRTHDAY_CAP_REQ', evidence: 'CSV_UNIQUE', candidates: '' }]]),
	}));
	assert.ok(/csv_name_from_inner_namespace_at_outer_wire/.test(c.blockers));
});

check('identity pairs are never counted as admission candidates', () => {
	const r = refs({ manifest: [{ name: 'eServer_LOGIN_REQ', raw: 1, logical: 1 }] });
	const c = classify(obs({ wire_raw: '1', logical_values: '1' }), r);
	assert.strictEqual(c.identity_pair_no_translation_needed, 'yes');
	assert.strictEqual(c.pair_source, 'manifest_identity');
	assert.strictEqual(c.admission_eligible, 'no');
});

check('a cross-name route absent from the manifest is labelled csv_only, not name-matched', () => {
	const c = classify(obs({ wire_raw: '858', logical_values: '858' }), refs({
		manifest: [],
		names: new Map([[858, { name: 'eServer_GAME_OPTION_GET_REQ', evidence: 'CSV_UNIQUE', candidates: '' }]]),
	}));
	assert.strictEqual(c.pair_source, 'csv_only');
	assert.strictEqual(c.name_agreement, 'none');
});

check('eligibility needs the pair actually exercised by the capture', () => {
	// Wire seen, complete body, but the resolved logical is still the wire: mapping not exercised.
	const c = classify(obs({}), refs());
	assert.strictEqual(c.rx_pair_confirmed_by_capture, 'no');
	assert.ok(/manifest_pair_not_exercised_by_capture/.test(c.blockers));
	assert.strictEqual(c.admission_eligible, 'no');
	const exercised = classify(obs({ logical_values: '1203', mapping_applied: 'true' }), refs());
	assert.strictEqual(exercised.rx_pair_confirmed_by_capture, 'yes');
	assert.strictEqual(exercised.admission_eligible, 'yes');
});

check('reconcile reports an unexercised reshuffle as such, not as a disagreement', () => {
	const classified = [classify(obs({}), refs())];
	const row = {
		direction: 'C->S', wire: 1800, logical: 1203, name: 'eServer_GET_AVATAR_REQ',
		class: 'CaptureConfirmed', body: 'BodyVerified', collision: 'None', evidence_ref: 'csv:1789',
	};
	const out = reconcile([row], classified);
	assert.strictEqual(out[0].verdict, 'register_logical_not_exercised_by_capture');
});

check('reconcile agrees when the register and engine match', () => {
	const classified = [classify(obs({ wire_raw: '1', logical_values: '1' }),
		refs({ manifest: [{ name: 'eServer_LOGIN_REQ', raw: 1, logical: 1 }] }))];
	const out = reconcile([{
		direction: 'C->S', wire: 1, logical: 1, name: 'eServer_LOGIN_REQ',
		class: 'CaptureConfirmed', body: 'Partial', collision: 'None', evidence_ref: 'csv:3',
	}], classified);
	assert.strictEqual(out[0].verdict, 'agree');
});

check('reconcile flags a register claim that no capture row supports', () => {
	const out = reconcile([{ direction: 'S->C', wire: 71, logical: 1555, name: 'x',
		class: 'NameMatched', body: 'Unknown', collision: 'ChainRisk', evidence_ref: 'csv:70' }], []);
	assert.strictEqual(out[0].verdict, 'register_claim_has_no_capture_row');
});

// End-to-end, only when a Part A inventory is present: the unit checks above already pin the
// rules, and this confirms the wiring still produces files instead of throwing.
const evidenceDir = path.join(ROOT, 'reports', 'Task12', 'evidence');
const readClassification = () => {
	const lines = fs.readFileSync(path.join(evidenceDir, 'evidence_classification.tsv'), 'utf8')
		.replace(/\r/g, '').split('\n').filter(l => l !== '');
	const head = lines[0].split('\t');
	return lines.slice(1).map(l => {
		const c = l.split('\t');
		const o = {};
		head.forEach((h, i) => { o[h] = c[i] === undefined ? '' : c[i]; });
		return o;
	});
};
if (fs.existsSync(path.join(evidenceDir, 'opcode_observations.tsv'))) {
	check('end-to-end run writes classification, reconciliation and ledger', () => {
		execFileSync(process.execPath, [path.join(ROOT, 'tools', 'evidence_classify.js')], { cwd: ROOT, stdio: 'pipe' });
		for (const f of ['evidence_classification.tsv', 'promotion_summary.json', 'outstanding_evidence.tsv', 'register_reconciliation.tsv']) {
			assert.ok(fs.existsSync(path.join(evidenceDir, f)), f + ' missing');
		}
		const summary = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'promotion_summary.json'), 'utf8'));
		assert.strictEqual(summary.runtime_modified, false);
		assert.strictEqual(summary.gates_touched, false);
		assert.ok(summary.rules.length >= 4);
	});

	// This check used to read `admission_eligible_count === 0` off the live corpus, and the reason it
	// could was a premise about the tree, not a rule of the engine: while both translation gates were
	// false every captured row resolved to its own wire, so no capture could confirm a pair. Since
	// Increments 24-25 the tree is ARMED_APPROVED and the owner's live sessions have put translated
	// traffic into the capture files, so the corpus now does carry eligible pairs and the old literal
	// is simply false — see the counts in the check below. Deleting the rule with the premise would be
	// the relaxed-to-pass move this campaign forbids, so the premise is reconstructed instead of the
	// expectation: the same observations, projected back into the shape a dormant capture has (each row
	// resolved to its own wire, mapping_applied=false), must still promote nothing. That is a strictly
	// stronger statement than the one it replaces, because it holds for whatever the corpus grows next
	// rather than only while nobody has run an armed client.
	check('the engine promotes nothing from a capture made with translation disabled', () => {
		const live = fs.readFileSync(path.join(evidenceDir, 'opcode_observations.tsv'), 'utf8');
		const lines = live.split(/\r?\n/).filter(l => l !== '');
		const head = lines[0].split('\t');
		const col = name => {
			const i = head.indexOf(name);
			assert.ok(i >= 0, `opcode_observations.tsv has no ${name} column, so a dormant capture cannot be projected`);
			return i;
		};
		const wire = col('wire_raw'), logical = col('logical_values'), count = col('logical_value_count'), applied = col('mapping_applied');
		const dormant = lines.slice(1).map(l => {
			const c = l.split('\t');
			c[logical] = c[wire];
			c[count] = '1';
			c[applied] = 'false';
			return c.join('\t');
		});
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inc8-dormant-'));
		try {
			fs.writeFileSync(path.join(dir, 'opcode_observations.tsv'), [head.join('\t'), ...dormant].join('\r\n') + '\r\n', 'utf8');
			execFileSync(process.execPath, [path.join(ROOT, 'tools', 'evidence_classify.js'), '--evidence', dir],
				{ cwd: ROOT, stdio: 'pipe' });
			const summary = JSON.parse(fs.readFileSync(path.join(dir, 'promotion_summary.json'), 'utf8'));
			assert.strictEqual(summary.admission_eligible_count, 0,
				'a capture taken with translation disabled cannot prove a mapping');
			// The projection has to be a real capture corpus, not a vacuous one: if translating the
			// rows also emptied them, zero eligible would prove nothing. These two are the classes the
			// un-projected rules reach for the same wires, so the run is a like-for-like comparison.
			assert.ok(Object.keys(summary.classes_assigned).length > 0, 'the dormant projection classified nothing');
			assert.strictEqual(dormant.length, lines.length - 1, 'the projection dropped observation rows');
		} finally {
			fs.rmSync(dir, { recursive: true, force: true });
		}
	});

	// What the armed corpus DOES admit, checked against the code rather than against a number: an
	// eligible row must be a pair the shipped RX resolver can actually perform, and it must carry the
	// capture-side proof the rule claims. tools/explain_broad_mapping_walk.js replays the walk the C#
	// runs — the owner's authorized list seeded first, then the demand rows, then the manifest with the
	// chain guard — so `rxKept` is the offline read of BroadTestMappingSet.RxEntries, and the seeds make
	// it the full set of RX pairs the runtime translates today.
	check('what the armed corpus admits is a pair the shipped resolvers perform', () => {
	const classified = readClassification();
		const summary = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'promotion_summary.json'), 'utf8'));
		const eligible = classified.filter(r => r.admission_eligible === 'yes');
		assert.strictEqual(eligible.length, summary.admission_eligible_count,
			'promotion_summary.json and evidence_classification.tsv disagree about how much is admitted');
		const walk = require(path.join(ROOT, 'tools', 'explain_broad_mapping_walk.js'));
		const performed = new Set([...walk.rxKept].map(([k, v]) => `${k}->${v}`));
		assert.ok(eligible.length > 0, 'the armed tree admits nothing, which means the capture has no translated row');
		for (const r of eligible) {
			const what = `${r.direction} ${r.wire_raw}->${r.logical_values_observed} ${r.manifest_names || r.csv_name}`;
			assert.strictEqual(r.direction, 'C->S', `${what}: only an RX capture can confirm a pair (rule 3 caps TX)`);
			assert.strictEqual(r.rx_pair_confirmed_by_capture, 'yes', `${what}: eligible without the pair being exercised`);
			assert.strictEqual(r.pair_source, 'manifest_non_identity', `${what}: an identity pair needs no admission`);
			assert.ok(r.mapping_applied.split('|').includes('true'),
				`${what}: eligible on a capture that never applied a mapping — the dormant rule leaked`);
			assert.ok(performed.has(`${r.wire_raw}->${r.logical_values_observed}`),
				`${what}: admitted from evidence, but no shipped RX resolver translates this pair`);
		}
		measure(`admitted ${eligible.length} RX pair(s), every one of them in the shipped broad/authorized walk`);
	});
} else {
	console.log('note: no Part A inventory found; end-to-end checks skipped (run tools/capture_intake.js)');
}

let failed = 0;
for (const [status, name] of checks) {
	if (status === 'FAIL') failed++;
	console.log(`${status}  ${name}`);
}
console.log(`\n${checks.length - failed}/${checks.length} evidence-classify checks passed`);
if (failed) process.exitCode = 1;
