// Task 13 Increment 24 — acceptance suite for tools/scratch_activation_dryrun.js.
//
// WHY THIS SUITE EXISTS. The dry-run artifact is the half of the owner's activation packet that answers
// "can this set actually be shipped with the toolchain the project documents?", and the digest and
// source-hash half that says "this is exactly the set being activated". Both are generated. A generated
// artifact is evidence only while somebody re-derives it, so this suite re-runs the tool, re-parses
// every pair the record claims was carried, re-computes the published source hashes from the live tree,
// and cross-checks the authorized set against the authorization module AND the other instrument in the
// campaign (the lobby-burst replay register) so none of the three can quietly drift apart.
//
// WHY IT CHANGED SHAPE RATHER THAN BEING RELAXED. This file used to be the Increment 22 suite: nine
// scenarios, four digests, and assertions that the shipped approval lists are EMPTY and both gates are
// false. Section 3 of the Increment 24 authorization makes those premises false on purpose — the tree is
// supposed to end this increment carrying four RX pairs, two TX pairs and two open gates. A suite that
// pins "empty" after an activation is not a safety check, it is a stale snapshot, and the only way to
// keep it green would be to delete it. So every dormancy pin became a membership test against
// tools/approved_activation_set.js, which is the file the owner's message is transcribed into:
//   - "both lists are empty"              -> "the lists are DORMANT or exactly the authorized set";
//   - "the gate is closed"                -> "no gate is open over an empty list" + the state did not move;
//   - "six RX + two TX is the proposal"   -> kept as the INHERITED S1 proposal, plus S9 = the authorized
//     four (the set being shipped), plus S10 = the authorized set with one section-4 exclusion added,
//     whose measured verdict (it CARRIES) is the finding this increment had to record.
// Coverage went from 9 scenarios to 12 and from 4 digests to 7; nothing was dropped. §6 of the MASTER
// TASK forbids silently weakening a test to obtain green, so the diff between the two generations of
// this file is a re-point to a new authority rather than a loosening: a third, unauthorized set now
// fails A07/C04/B04/D03, where previously it could not even be expressed.
//
// WHAT IS ASSERTED, IN ORDER OF THE FAILURE IT CLOSES:
//   A  the scenario record is whole and internally honest — twelve scenarios, every one matched, no
//      partial write, the manifest block never rewritten, the NOTE counts re-derived here from the
//      shipped 735 rows and the generator's own read order, no temp path leaked;
//   B  the pairs the generator "carried" are re-parsed here out of the emitted C# initialiser and equal
//      the seeded pairs, so a carry-over that silently dropped, added or re-ordered a pair cannot pass;
//   C  the authorized set is the same set in all three instruments, its seven digests are distinct,
//      member-sensitive, mode-independent and still the measured ones, and the source hashes are live;
//   D  the tool is structurally incapable of touching the shipped tree, refuses a tree armed with a
//      foreign set for real, and the shipped tree did not move during this run;
//   E  the committed markdown is a byte-prefix of a fresh render, both appended probe transcripts are
//      green with the check counts this increment measured, and every table and claim still holds.
//
// SAFETY. The tool under test writes only inside os.tmpdir(); this suite writes only inside its own temp
// directory and its mirror. The shipped table and Conf.cs are hashed before and after the run. Nothing
// here activates a mapping, populates a production approval list, opens a translation gate, grants an
// activation permission, starts a client or a server, opens a socket, sends a packet, reads a database
// or touches Anti-Cheat.
//
// Mutation-control hooks, used by tools/run_increment22_mutation_controls.sh (Parts 3 and 4):
//   INC24_DRYRUN=<path>       run a scratch copy of this tool (must sit at <mirror>/tools/);
//   INC_DRYRUN_GENERATOR=<p>  inherited by the tool, so the table generator can be mutated instead.
// With neither set, the shipped instruments are exercised.
//
// Usage: node tools/tests/scratch_activation_dryrun_acceptance.js
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const DRYRUN = process.env.INC24_DRYRUN
	? path.resolve(process.env.INC24_DRYRUN)
	: path.join(ROOT, 'tools', 'scratch_activation_dryrun.js');
const COMMITTED = path.join(ROOT, 'reports', 'Task12', 'Task13', 'Task13_Increment25_ScratchActivationDryRun.md');
const REPLAY_TSV = path.join(ROOT, 'reports', 'Task12', 'Task13', 'Task13_Increment22_LobbyBurstReplay.tsv');
const SHIPPED_TABLE = path.join(ROOT, 'AgentServer', 'AgentServer.Structuring.Opcode', 'R187237OpcodeTable.cs');
const CONF_SOURCE = path.join(ROOT, 'AgentServer', 'AgentServer', 'Conf.cs');
const PAIR_LITERAL = /new KeyValuePair<ushort, ushort>\(\s*(\d+)\s*,\s*(\d+)\s*\)/g;
const ENTRY_LITERAL = /new Entry\(\s*"[^"]*"\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g;

// The authorization is the authority this suite checks membership against. It is the transcription of
// sections 1 and 4 of the owner's message, and the tool under test reads the same file — so the checks
// below compare the RECORDED behaviour with the STATED authorization rather than with a copy of either
// kept here.
const approval = require(path.join(ROOT, 'tools', 'approved_activation_set.js'));

const AUTHORIZED_RX = approval.APPROVED_RX.map(p => `${p.key}->${p.value}`);
const AUTHORIZED_TX = approval.APPROVED_TX.map(p => `${p.key}->${p.value}`);
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const tableHashBefore = sha(SHIPPED_TABLE);
const confHashBefore = sha(CONF_SOURCE);
const stateBefore = approval.classify(approval.readStateIn(ROOT));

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

// ---------------------------------------------------------------- run the tool under test

function spawn(file, args, opts) {
	const r = spawnSync(process.execPath, [file, ...args],
		Object.assign({ encoding: 'utf8', cwd: ROOT, maxBuffer: 64 << 20 }, opts || {}));
	if (r.error) throw r.error;
	return r;
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inc24-dryrun-accept-'));
const first = spawn(DRYRUN, ['--json', '--out', path.join(tmp, 'fresh1.md')]);
const second = spawn(DRYRUN, ['--json', '--out', path.join(tmp, 'fresh2.md')]);
// The tool is fail-closed: it prints its record and only then exits non-zero when a verdict disagrees
// with its own model of the generator's guards, and it refuses outright on a tree armed with a set the
// authorization does not describe. So a refusal is read as both a finding (A00) and a record: the
// substantive checks still judge what the guard actually did. A suite that crashed instead would hide
// the difference between "the guard changed" and "the harness broke".
let record = { scenarios: [], artifact: '', generator: '', baseline: {} };
let renderFailure = null;
if (first.status !== 0) {
	const lastLine = (first.stderr || '').split('\n').filter(l => l.length).slice(-1)[0] || 'no output';
	renderFailure = `the dry-run tool refused to accept this tree: exited ${first.status}: ${lastLine}`;
}
try {
	const parsed = JSON.parse(first.stdout);
	if (parsed && Array.isArray(parsed.scenarios)) record = parsed;
	else renderFailure = renderFailure || 'the dry-run record has no scenarios array';
} catch (err) {
	renderFailure = renderFailure || `the dry-run tool exited ${first.status} without a parsable record: ${err.message}`;
}
const scenarios = record.scenarios || [];
const byId = new Map(scenarios.map(s => [s.id, s]));
const splitPair = p => {
	const [key, value] = p.split('->').map(Number);
	return { key, value };
};

// ---------------------------------------------------------------- authorities, read here

const shippedTable = fs.readFileSync(SHIPPED_TABLE, 'utf8').replace(/\r\n/g, '\n');
const replayTsv = fs.readFileSync(REPLAY_TSV, 'utf8').replace(/\r\n/g, '\n');
const replayLines = replayTsv.split('\n').filter(l => l.length && !l.startsWith('#'));
const replayHead = replayLines[0].split('\t');
const replayRows = replayLines.slice(1).map(l => {
	const c = l.split('\t');
	const o = {};
	replayHead.forEach((h, i) => { o[h] = c[i]; });
	return o;
});
const replayCandidateRx = replayRows.filter(r => r.candidate_rx !== 'NONE').map(r => r.candidate_rx);
// The replay tool's own TX claim set, read out of its source rather than from a copy kept here.
const replayToolSrc = fs.readFileSync(path.join(ROOT, 'tools', 'gen_lobby_burst_replay.js'), 'utf8');
const replayTxBlock = replayToolSrc.slice(replayToolSrc.indexOf('const CANDIDATE_TX = ['), replayToolSrc.indexOf('const candidateRx'));
const replayCandidateTx = [...replayTxBlock.matchAll(/logical:\s*(\d+)\s*,\s*raw:\s*(\d+)/g)].map(m => `${m[1]}->${m[2]}`);

const pairsOf = text => {
	if (text === null || text === undefined) return null;
	return [...text.matchAll(PAIR_LITERAL)].map(m => `${m[1]}->${m[2]}`);
};
const parseLists = source => {
	const out = {};
	for (const name of ['ApprovedRxEntries', 'ApprovedTxEntries']) {
		const marker = `public static readonly IReadOnlyList<KeyValuePair<ushort, ushort>> ${name} = `;
		const at = source.indexOf(marker);
		out[name] = at < 0 ? null : source.slice(at + marker.length, source.indexOf(';', at)).trim();
	}
	return out;
};
const manifestBlock = source => {
	const start = source.indexOf('public static readonly IReadOnlyList<Entry> All');
	const end = source.indexOf('.AsReadOnly();', start);
	return start < 0 || end < 0 ? null : source.slice(start, end);
};
// The 735 rows, re-read here instead of trusted from the tool: the NOTE model below is only an
// independent check of the generator if it is derived from the evidence and not from the code that
// produces it.
const manifestRows = new Set([...(manifestBlock(shippedTable) || '').matchAll(ENTRY_LITERAL)].map(m => `${m[1]}|${m[2]}`));
function manifestHas(pair, direction) {
	const [key, value] = pair.split('->').map(Number);
	// RX pairs are (raw, logical); TX pairs are (logical, raw). Reading the manifest one way for both
	// would report every approved TX pair as unmanifested.
	return direction === 'RX' ? manifestRows.has(`${key}|${value}`) : manifestRows.has(`${value}|${key}`);
}
function splitProbeTranscripts(committed) {
	const at = committed.indexOf('## 7. Part B');
	assert.ok(at >= 0, 'the committed artifact has no probe section');
	const blocks = committed.slice(at).split('```text').slice(1).map(b => b.split('```')[0]);
	assert.strictEqual(blocks.length, 2, `${blocks.length} probe transcripts, expected one per mode`);
	return blocks;
}

// =========================================================== A — the scenario record

console.log('--- A: the record says what the guard did, in its own words');
check('A00 the dry-run tool publishes a record on this tree rather than refusing to', () => {
	assert.strictEqual(renderFailure, null, renderFailure || '');
});
check('A01 twelve scenarios, S0..S11, each with the fields the artifact prints', () => {
	const ids = ['S0', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'S9', 'S10', 'S11'];
	assert.strictEqual(scenarios.length, 12, `${scenarios.length} scenarios`);
	assert.deepStrictEqual(scenarios.map(s => s.id), ids);
	for (const s of scenarios) {
		for (const field of ['title', 'why', 'verdict', 'expect', 'carried_rx', 'carried_tx', 'seeded_rx',
			'seeded_tx', 'owner_approval_match', 'note_count', 'expect_notes', 'survived', 'matched']) {
			assert.ok(field in s, `${s.id} has no "${field}" field`);
		}
		assert.ok(s.title.length > 10 && s.why.length > 10, `${s.id} has a stub title or rationale`);
		assert.ok(['carry', 'refuse'].includes(s.verdict), `${s.id} verdict "${s.verdict}"`);
	}
	// The scenario list is a constant in the tool; the ids have to still be the ones it declares.
	const declared = [...fs.readFileSync(DRYRUN, 'utf8').matchAll(/^\s*id:\s*"(S\d+)"/gm)].map(m => m[1]);
	assert.deepStrictEqual(declared, scenarios.map(s => s.id), 'the record and the tool disagree about which scenarios ran');
});
check('A02 every scenario matched, wrote nothing it should not, and left the manifest alone', () => {
	for (const s of scenarios) {
		assert.strictEqual(s.matched, true, `${s.id} did not match its expectation`);
		assert.strictEqual(s.verdict, s.expect, `${s.id} wanted ${s.expect}, got ${s.verdict}`);
		assert.strictEqual(s.target_untouched, true,
			`${s.id}: the generator rewrote the scratch file instead of carrying it byte-for-byte`);
		assert.strictEqual(s.manifest_untouched, true,
			`${s.id}: the 735-entry manifest block moved, so this run edited evidence and not just the lists`);
	}
});
check('A03 the verdict split is seven carries and five refusals, and exit codes agree', () => {
	const carried = scenarios.filter(s => s.verdict === 'carry').map(s => s.id);
	assert.deepStrictEqual(carried, ['S0', 'S1', 'S3', 'S4', 'S9', 'S10', 'S11'], `carried: ${carried.join(',')}`);
	for (const s of scenarios) {
		assert.strictEqual(s.exit === 0, s.verdict === 'carry', `${s.id} exit ${s.exit} vs ${s.verdict}`);
		assert.ok(s.mutated === (s.id === 'S7' || s.id === 'S8'), `${s.id} mutated flag`);
	}
	const tail = (first.stderr || '').split('\n').filter(l => l.includes('scenarios:'));
	assert.ok(tail.some(l => l.includes('7 carried, 5 refused')), `console summary: ${tail.join(' ')}`);
});
// The NOTE model, derived here: a list whose read THREW prints nothing (the generator collects problems
// and throws before it flushes notes), the RX list is read before the TX list, and a note means the pair
// is not one of the 735 name-matched rows. So the expected count for a refusal that names
// ApprovedTxEntries is the RX-side count only — exactly the asymmetry S2 shows.
function expectedNoteCount(s) {
	const threw = (/CarryOverError: (ApprovedRxEntries|ApprovedTxEntries)/.exec(s.stdout.join('\n')) || [])[1] || null;
	if (threw === 'ApprovedRxEntries') return 0;
	const rx = s.seeded_rx.filter(p => !manifestHas(p, 'RX')).length;
	return threw === 'ApprovedTxEntries' ? rx : rx + s.seeded_tx.filter(p => !manifestHas(p, 'TX')).length;
}
check('A04 every NOTE count is re-derived here from the manifest and the read order, not remembered', () => {
	const modelled = scenarios.map(s => [s.id, s.note_count, expectedNoteCount(s)]);
	for (const [id, actual, want] of modelled) {
		assert.strictEqual(actual, want, `${id} printed ${actual} note(s); the model derived here says ${want}`);
		assert.strictEqual(byId.get(id).expect_notes, want, `${id}: the tool expected ${byId.get(id).expect_notes}, this suite says ${want}`);
	}
	// 858 -> 653 is the only off-manifest pair in every seeded set, so a note about anything else would
	// mean the warning's scope widened — the one thing the owner's acceptance of the NOTE was conditioned on.
	for (const s of scenarios) {
		for (const note of s.notes) {
			assert.ok(/\(858, 653\)/.test(note), `${s.id} printed a note nobody predicted the content of: ${note}`);
			assert.ok(note.includes('is not a row of the name-matched manifest'),
				`${s.id}: the note is no longer the manifest-membership warning the packet describes`);
			assert.ok(s.seeded_rx.includes('858->653'), `${s.id} noted 858 but did not seed it`);
		}
	}
	// S3 is the isolation run: without 858 -> 653 the note must vanish, which is what localises it.
	assert.ok(!byId.get('S3').seeded_rx.includes('858->653'), 'S3 was supposed to drop the un-derivable pair');
	// The pair the NOTE is about is one the owner named, and it is the only such pair in the set.
	assert.ok(AUTHORIZED_RX.includes('858->653'), 'the NOTE pair is not in the authorized set');
	assert.strictEqual(approval.NOTE_PAIR_RX.key, 858);
	assert.strictEqual(approval.NOTE_PAIR_RX.value, 653);
	measure(`A04 NOTE counts re-derived: ${modelled.map(r => `${r[0]}=${r[1]}`).join(' ')}`);
});
check('A05 the refusals are the guards firing, not the tool crashing for another reason', () => {
	const text = id => scenarios.find(s => s.id === id).stdout.join('\n');
	assert.ok(/chains, because 71 is itself an approved key/.test(text('S2')), `S2: ${text('S2')}`);
	assert.ok(/CarryOverError/.test(text('S2')), 'S2 must be a deliberate carry-over refusal, not an unrelated throw');
	assert.ok(/858/.test(text('S5')) && /approved twice|already approved|duplicate|twice/i.test(text('S5')), `S5: ${text('S5')}`);
	assert.ok(/ushort|65535|range|domain/i.test(text('S6')), `S6: ${text('S6')}`);
	assert.ok(/ApprovedRxEntries/.test(text('S7')), `S7 must name the declaration it could not read: ${text('S7')}`);
	assert.ok(/ApprovedRxEntries|initializer|cannot|parse/i.test(text('S8')), `S8: ${text('S8')}`);
	for (const id of ['S2', 'S5', 'S6', 'S7', 'S8']) {
		assert.ok(byId.get(id).stack_lines_omitted > 0, `${id}: no stack lines were omitted, so this is not a thrown refusal`);
	}
});
check('A06 no line of the record is machine-relative, so the artifact reproduces on any checkout', () => {
	let quoted = 0;
	for (const s of scenarios) {
		for (const line of s.stdout) {
			assert.ok(!/inc2[24]-(dryrun|mirror)-[A-Za-z0-9]{6}/.test(line), `${s.id} printed an unscrubbed temp directory: ${line}`);
			assert.ok(!/[A-Za-z]:[\\/]/.test(line), `${s.id} printed this checkout's absolute path: ${line}`);
			assert.ok(!/^Node\.js v\d/.test(line), `${s.id} pinned the Node version of one machine: ${line}`);
			if (line.includes('<repo>')) quoted++;
		}
	}
	// A refusal quotes the generator's own file and line; that is the citation the packet rests on, so
	// the placeholder has to be present rather than the path silently dropped.
	assert.ok(quoted >= 4, `only ${quoted} refusal lines kept their <repo>-relative generator citation`);
	// S9 is the run whose output file the runner compiles the probe against, so its scratch path has to
	// be named in its own carry-over line — otherwise section 7 would describe a file nobody printed.
	const s9 = byId.get('S9');
	assert.ok(s9.stdout.some(l => new RegExp(`approval lists carried: rx=${AUTHORIZED_RX.length} tx=${AUTHORIZED_TX.length}`).test(l)),
		`S9 did not report carrying the authorized set: ${s9.stdout.join(' / ')}`);
	assert.ok(s9.stdout.some(l => /<scratch>[\\/]S9_table\.cs/.test(l)), 'the S9 carry-over line no longer names the scratch file it wrote');
});
check('A07 exactly one scenario seeds the authorized set, and the authorization itself says so', () => {
	// S0 is the unseeded control: its "seeded" pairs ARE the shipped tree's live pairs, so on an armed
	// tree it reports owner_approval_match too. That column answers two different questions depending on
	// the row, and conflating them would let a second scenario claim to be the authorized set unnoticed.
	// So the seeding claim is tested only over scenarios that seed, and S0's match is tested as what it
	// actually is — a restatement of the tree state, which the clause at the bottom re-derives here.
	const seeded = scenarios.filter(s => !s.baseline);
	const matching = seeded.filter(s => s.owner_approval_match).map(s => s.id);
	assert.deepStrictEqual(matching, ['S9'], `${matching.join(', ')} claim to seed the authorized set`);
	const unmatching = seeded.filter(s => !s.owner_approval_match).map(s => s.id);
	assert.strictEqual(unmatching.length, seeded.length - 1, `${unmatching.join(', ')} unexpectedly matches`);
	const baseline = scenarios.filter(s => s.baseline);
	assert.strictEqual(baseline.length, 1, `${baseline.map(s => s.id).join(', ')} are marked as controls`);
	// owner_approval_match is the tool's own comparison; redo it here from the module so a bug in the
	// tool cannot make a wrong set look authorized.
	const s9 = byId.get('S9');
	assert.ok(approval.sameSet(s9.seeded_rx.map(splitPair), approval.APPROVED_RX), 'S9 RX is not the authorized set');
	assert.ok(approval.sameSet(s9.seeded_tx.map(splitPair), approval.APPROVED_TX), 'S9 TX is not the authorized set');
	// The control's match has to follow the tree, not lead it: it is yes exactly when the shipped state
	// is the authorized one, which is the same question the preflight asks independently.
	const armedApproved = record.baseline.verdict === 'ARMED_APPROVED';
	assert.strictEqual(baseline[0].owner_approval_match, armedApproved,
		`the control reports owner_approval_match=${baseline[0].owner_approval_match} against a ${record.baseline.verdict} tree`);
	// And the baseline is a state this tool is allowed to describe, which is the preflight's whole job.
	assert.ok(['DORMANT', 'ARMED_APPROVED'].includes(record.baseline.verdict),
		`the tool ran against ${record.baseline.verdict}: ${(record.baseline.findings || []).join('; ')}`);
});

// =========================================================== B — carried pairs re-parsed

console.log('--- B: "carried verbatim" re-measured from the emitted C# initializer');
check('B01 every carrying run re-emits exactly the pairs it was seeded, in seeded order', () => {
	for (const s of scenarios.filter(x => x.verdict === 'carry')) {
		assert.deepStrictEqual(pairsOf(s.carried_rx), s.seeded_rx, `${s.id} RX carried != seeded`);
		assert.deepStrictEqual(pairsOf(s.carried_tx), s.seeded_tx, `${s.id} TX carried != seeded`);
		assert.strictEqual(s.survived, true, `${s.id} reports the initializer text did not survive`);
	}
});
check('B02 the control carries the shipped file\'s own initializer, whatever state it is in', () => {
	// Before Increment 24 this compared S0 against the empty initializer, which silently meant "the only
	// tree this tool may describe is a dormant one". The honest invariant is that an unmodified copy
	// round-trips byte-for-byte, so the comparison is against the live initializer text.
	const s0 = byId.get('S0');
	const live = parseLists(shippedTable);
	assert.strictEqual(s0.carried_rx, live.ApprovedRxEntries, 'S0 did not round-trip the shipped RX initializer');
	assert.strictEqual(s0.carried_tx, live.ApprovedTxEntries, 'S0 did not round-trip the shipped TX initializer');
	assert.strictEqual(s0.baseline, true, 'S0 must be the unseeded control');
});
check('B03 S1 is the inherited six-RX proposal; S3/S4 are its documented variants', () => {
	const s1 = byId.get('S1');
	assert.deepStrictEqual(s1.seeded_rx, ['858->653', '1800->1203', '1761->1129', '217->716', '1004->429', '780->1764']);
	assert.deepStrictEqual(s1.seeded_tx, ['815->377', '1555->71']);
	assert.deepStrictEqual(pairsOf(s1.carried_rx), s1.seeded_rx, 'the six RX pairs did not survive the regeneration');
	assert.deepStrictEqual(pairsOf(s1.carried_tx), s1.seeded_tx, 'the two TX pairs did not survive the regeneration');
	assert.ok(!s1.seeded_tx.includes('71->914'), 'the Divination row must not be part of the proposed TX set');
	assert.deepStrictEqual(byId.get('S3').seeded_rx, s1.seeded_rx.filter(p => p !== '858->653'));
	assert.deepStrictEqual(byId.get('S4').seeded_rx, [...s1.seeded_rx, '111->720']);
});
check('B04 S9 carries the authorized set verbatim, and the chain guard still bites behind it', () => {
	const s9 = byId.get('S9');
	assert.deepStrictEqual(s9.seeded_rx, AUTHORIZED_RX, 'S9 is not seeded from the authorization module');
	assert.deepStrictEqual(s9.seeded_tx, AUTHORIZED_TX, 'S9 TX is not seeded from the authorization module');
	assert.deepStrictEqual(pairsOf(s9.carried_rx), AUTHORIZED_RX, 'the authorized RX pairs did not survive the regeneration');
	assert.deepStrictEqual(pairsOf(s9.carried_tx), AUTHORIZED_TX, 'the authorized TX pairs did not survive the regeneration');
	// The set the owner approved is only boot-safe while 71 -> 914 stays out; S2 is that guard, run one
	// scenario earlier with the same six RX pairs plus the Divination row.
	assert.strictEqual(byId.get('S2').verdict, 'refuse', 'the TX chain guard no longer refuses 71->914 alongside 1555->71');
	assert.ok(!AUTHORIZED_TX.includes('71->914'), 'the authorization itself contains the pair section 4 excludes');
	for (const ex of approval.EXCLUDED_RX.concat(approval.EXCLUDED_TX)) {
		const label = `${ex.key}->${ex.value}`;
		assert.ok(!AUTHORIZED_RX.includes(label) && !AUTHORIZED_TX.includes(label),
			`the authorized set contains the section-4 exclusion ${label}`);
	}
});
check('B05 S10 CARRIES a widening and S11 carries the rollback — both are findings, not passes', () => {
	// The generator is a carry-over tool, not an authorization tool. Recording that here means the suite
	// goes red if somebody later claims the toolchain protects the approved set, or if that changes.
	const s10 = byId.get('S10');
	assert.strictEqual(s10.verdict, 'carry', 'S10 no longer demonstrates that an unapproved pair rides along');
	assert.strictEqual(s10.owner_approval_match, false, 'S10 must not look like the authorized set');
	assert.deepStrictEqual(s10.seeded_rx, [...AUTHORIZED_RX, '1004->429']);
	const s11 = byId.get('S11');
	assert.strictEqual(s11.verdict, 'carry', 'an emptied pair of lists must stay a generator-stable state (the rollback shape)');
	assert.deepStrictEqual(pairsOf(s11.carried_rx), [], 'S11 did not carry an empty RX list');
	assert.deepStrictEqual(pairsOf(s11.carried_tx), [], 'S11 did not carry an empty TX list');
});
check('B06 a refusal carries nothing: the scratch file still holds exactly what was seeded', () => {
	// A refusal has to leave the file alone, so the lists read back after the throw are the seeded ones.
	// If the generator ever wrote a partial activation this comparison is what catches it.
	for (const s of scenarios.filter(x => x.verdict === 'refuse' && !x.mutated)) {
		assert.deepStrictEqual(pairsOf(s.carried_rx), s.seeded_rx, `${s.id}: the RX list moved on a refusal`);
		assert.deepStrictEqual(pairsOf(s.carried_tx), s.seeded_tx, `${s.id}: the TX list moved on a refusal`);
		assert.ok(!/KeyValuePair<ushort, ushort>>\(\)\.AsReadOnly/.test(s.carried_rx)
			&& !/KeyValuePair<ushort, ushort>>\(\)\.AsReadOnly/.test(s.carried_tx),
		`${s.id}: a refusal cleared the seeded list, which is a partial write`);
	}
	// The mutated refusals have no seeded pairs to compare against; their guard is target_untouched (A02)
	// plus the reader's own inability to find a list, which the record shows as a null.
	assert.strictEqual(byId.get('S7').carried_rx, null, 'S7 deletes ApprovedRxEntries, so the reader must not find one');
	assert.ok(!byId.get('S8').carried_rx.includes('KeyValuePair<ushort, ushort> {'),
		'S8 seeds an array the reader is supposed to reject as unreadable');
});

// =========================================================== C — one authorization, three instruments

console.log('--- C: the authorized set is the same set everywhere, and its fingerprints hold');
check('C01 the inherited S1 RX set is the RX set the lobby-burst register replays', () => {
	assert.deepStrictEqual([...byId.get('S1').seeded_rx].sort(), [...replayCandidateRx].sort(),
		'the dry-run and the replay instrument are reviewing different candidate sets');
});
check('C02 the inherited S1 TX set is the reply set the replay tool resolves against', () => {
	assert.deepStrictEqual([...byId.get('S1').seeded_tx].sort(), [...replayCandidateTx].sort(),
		'the two instruments disagree about which TX replies are proposed');
});
check('C03 the authorized set is the replayed proposal MINUS the two section-4 exclusions PLUS the named live-session additions', () => {
	// Validation 2.7 ("no unapproved mapping is included"), stated as the difference between the packet
	// the owner was asked to approve and the set the owner approved. Anything else in this diff means the
	// activation widened or narrowed the authorization silently. Increment 25 widened it on purpose, once,
	// under a second authorization, so the additions half of the diff is now compared against the module's
	// own list of what that authorization named rather than against an empty expectation.
	const proposed = byId.get('S1').seeded_rx;
	const dropped = proposed.filter(p => !AUTHORIZED_RX.includes(p)).sort();
	const added = AUTHORIZED_RX.filter(p => !proposed.includes(p));
	const additionPairs = approval.ADDITIONS_RX.map(p => `${p.key}->${p.value}`);
	assert.deepStrictEqual(dropped, ['1004->429', '780->1764'], `RX dropped: ${dropped.join(', ')}`);
	assert.deepStrictEqual(added.slice().sort(), additionPairs.slice().sort(),
		`RX added beyond the replay proposal: ${added.join(', ')} (the authorizations name ${additionPairs.join(', ')})`);
	for (const p of added) {
		assert.ok(!proposed.includes(p), `${p} is both a proposal row and a named addition, so the two halves overlap`);
		assert.ok(!dropped.includes(p), `${p} is named as both dropped and added`);
	}
	// The TX side never overlapped the proposal in membership terms: the proposal's two rows are still
	// authorized, and only the named TX addition is new.
	const txProposed = byId.get('S1').seeded_tx;
	const txAdded = AUTHORIZED_TX.filter(p => !txProposed.includes(p));
	assert.deepStrictEqual(txAdded, approval.ADDITIONS_TX.map(p => `${p.key}->${p.value}`), `TX added: ${txAdded.join(', ')}`);
	assert.deepStrictEqual(txProposed.filter(p => !AUTHORIZED_TX.includes(p)), [], 'a proposed TX row stopped being authorized');
	for (const p of dropped) {
		assert.ok(approval.EXCLUDED_RX.some(e => `${e.key}->${e.value}` === p), `${p} is neither authorized nor excluded`);
	}
	measure(`C03 authorized ${AUTHORIZED_RX.length} RX + ${AUTHORIZED_TX.length} TX; dropped from the proposal: ${dropped.join(', ')}; added beyond it: ${added.concat(txAdded).join(', ')}`);
});
check('C04 the shipped tree is in a state the authorization describes', () => {
	const state = approval.readStateIn(ROOT);
	const verdict = approval.classify(state);
	assert.ok(['DORMANT', 'ARMED_APPROVED'].includes(verdict.verdict),
		`the shipped tree is ${verdict.verdict}: ${verdict.findings.join('; ')}`);
	const lists = parseLists(shippedTable);
	const rx = pairsOf(lists.ApprovedRxEntries);
	const tx = pairsOf(lists.ApprovedTxEntries);
	assert.ok(rx !== null && tx !== null, 'an approval list declaration vanished from the shipped table');
	for (const p of rx) assert.ok(AUTHORIZED_RX.includes(p), `a production RX approval ${p} is not in the authorized set`);
	for (const p of tx) assert.ok(AUTHORIZED_TX.includes(p), `a production TX approval ${p} is not in the authorized set`);
	if (verdict.verdict === 'ARMED_APPROVED') {
		assert.deepStrictEqual(rx.slice().sort(), AUTHORIZED_RX.slice().sort(), 'armed, but the RX list is not the authorized set');
		assert.deepStrictEqual(tx.slice().sort(), AUTHORIZED_TX.slice().sort(), 'armed, but the TX list is not the authorized set');
	}
	// No state may carry a pair the owner named as unapproved, in either direction.
	for (const ex of approval.EXCLUDED_RX) {
		if (ex.value === null) continue;
		assert.ok(!rx.includes(`${ex.key}->${ex.value}`), `excluded RX ${ex.key}->${ex.value} is live in the shipped table`);
	}
	for (const ex of approval.EXCLUDED_TX) {
		assert.ok(!tx.includes(`${ex.key}->${ex.value}`), `excluded TX ${ex.key}->${ex.value} is live in the shipped table`);
	}
	measure(`C04 shipped tree state: ${verdict.verdict} (${verdict.summary})`);
});
// The seven digest populations the probe fingerprints, keyed by a slug that names the POPULATION rather
// than the label it was published under. The labels name the increment that decided the set and, for five
// of them, a member count. Increment 25 renamed the two authorized populations (…approved-rx4 / -tx2 →
// Task13-owner-approved-rx-set / -tx-set) for exactly the reason this table exists: a label that names a
// count goes stale the moment the owner authorizes one more mapping, while the digest — which hashes scope
// + label + every member field including activationPermission — is free to be the identity it always was.
// Keying by slug lets one check assert both halves of the claim at once ("the authorized set grew" AND
// "nothing else moved") instead of trading them for a blanket re-baseline.
//
// Every digest below was MEASURED off the compiled canonical serializer, never typed, and each state is
// re-read from a committed artifact rather than trusted from here:
//   today   — this tree (Increment 24's set plus the character-creation pair), in the artifact named by
//             COMMITTED above;
//   armed24 — the tree the owner's Increment 24 authorization produced, read out of that packet's own
//             transcript from the same run script;
//   dormant — the same populations before any activation flipped activationPermission (2026-11-12), which
//             is where the member-sensitivity half of this check gets proved: the label is identical
//             across the two rows, so a digest that moved between them moved because a MEMBER changed.
//
// Task 14.7 re-measured three of the seven today-values. The cause is one string: the Shu dispatch guard
// at ClientConnection.cs:1004-1010 is exactly one line long, so every cited range below it moved by one
// and the EvidenceRef of Rx 780->1764 went 1841-1843 -> 1842-1845 (LoginPathRegister.cs:99, corrected
// rather than left stale — tools/tests/citation_integrity_acceptance.js D4/D4c now pins the new
// coordinates). EvidenceRef is a hashed member field (ActivationCandidateSet.MemberIdentity), so the
// three populations carrying that row re-fingerprinted while their membership, permissions and
// classifications were untouched. The revert experiment measured this: restoring only that coordinate on
// a tree that still carried the whole Shu change reproduced all seven digests byte-for-byte, which is the
// evidence that the eServer_CHANNEL_INFO_REQ identity change moved no hashed field of any population.
const DIGEST_POPULATIONS = [
	{
		slug: 'authorized-rx', direction: 'rx', members: () => AUTHORIZED_RX, register: 'rx',
		today: ['Task13-owner-approved-rx-set', '78b40acde514d3127d7b1ba1b04f2414db435d14f5446a10a358fc1dc8c68348'],
		armed24: ['Task13-Increment24-owner-approved-rx4', 'c00bdbacb922bfdbb8cad8d6d03cdd403588a15b1f250bc2665b6da92ce27aab'],
		dormant: ['Task13-Increment24-owner-approved-rx4', '28cca84bc5d26234bce1135dd656c1762159f1ea05ea73101e38c2bd14def7bc'],
	},
	{
		slug: 'authorized-tx', direction: 'tx', members: () => AUTHORIZED_TX, register: 'tx',
		today: ['Task13-owner-approved-tx-set', '5023ed3b9f58280435ff260affe16bcacdc7c483b6f679e1ce3263acf579bef6'],
		armed24: ['Task13-Increment24-owner-approved-tx2', 'd9b00eddaceee0394f6f40859c80f7e2a79e680565979589e53f097288b0961d'],
		dormant: ['Task13-Increment24-owner-approved-tx2', '0ec031ef48bdef3771f541390b2ed883a65d8bd7117b4f716eff182ac8cecb33'],
	},
	{
		slug: 'refused-rx2', direction: 'rx', members: () => ['1004->429', '780->1764'],
		today: ['Task13-Increment24-owner-excluded-rx2-unapproved', '52f843deb7126f6fda09a86ed3fdcc65440edc5d886bca8f43b81e970c95a114'],
		armed24: ['Task13-Increment24-owner-excluded-rx2-unapproved', '724312763a1de9dfdae5bcb469443117cfef2b6ec6da8a80b0138261dba372e4'],
		dormant: ['Task13-Increment24-owner-excluded-rx2-unapproved', '724312763a1de9dfdae5bcb469443117cfef2b6ec6da8a80b0138261dba372e4'],
	},
	{
		slug: 'refused-divination-tx1', direction: 'tx', members: () => ['71->914'],
		today: ['Task13-Increment22-owner-decision-excluded-divination-tx1', '0481f8355ac73644e908218519bb9d47147386d8dc5c6405b8039d9da3993ff0'],
		armed24: ['Task13-Increment22-owner-decision-excluded-divination-tx1', '0481f8355ac73644e908218519bb9d47147386d8dc5c6405b8039d9da3993ff0'],
		dormant: ['Task13-Increment22-owner-decision-excluded-divination-tx1', '0481f8355ac73644e908218519bb9d47147386d8dc5c6405b8039d9da3993ff0'],
	},
	{
		// The six RX wires the Increment 22 lobby-burst packet enumerated, pinned to those six and not to
		// whatever the register's RX candidate population is today — the register has since gained
		// Rx 1456->345, and a label naming six must keep fingerprinting six or the old-versus-new
		// comparison the packet promises becomes a comparison of two different sizes.
		slug: 'lobby-rx6', direction: 'rx', members: () => byId.get('S1').seeded_rx,
		today: ['Task13-Increment22-owner-decision-lobby-critical-rx6', '0c71970274237192babbff849ed146790e0a16a2f4ac7ef478ce225a79b6807e'],
		armed24: ['Task13-Increment22-owner-decision-lobby-critical-rx6', 'e331ff9ab87b0eebe3fb0469da45e7d3887d88f06f9ff116cb3431031118d947'],
		dormant: ['Task13-Increment22-owner-decision-lobby-critical-rx6', '2e7cb3af49f979c1372b0ef8a719e1c4eeca517c399a3f40ae0857c6fc3db606'],
	},
	{
		slug: 'lobby-tx2', direction: 'tx', members: () => byId.get('S1').seeded_tx,
		today: ['Task13-Increment22-owner-decision-lobby-critical-tx2', '0660eb5124ea7d18a78679b7fb1bd998213a4697817f360a0de24857230b87a5'],
		armed24: ['Task13-Increment22-owner-decision-lobby-critical-tx2', '0660eb5124ea7d18a78679b7fb1bd998213a4697817f360a0de24857230b87a5'],
		dormant: ['Task13-Increment22-owner-decision-lobby-critical-tx2', 'd11adacf0e1d249d4ffa1bdc0660e893e3d65d9415a3b196b009f2b600be293b'],
	},
	{
		slug: 'lobby-rx7', direction: 'rx', members: () => byId.get('S4').seeded_rx,
		today: ['Task13-Increment22-owner-decision-lobby-critical-rx7-with-111', 'd0d664a9a5f81b1ea90fa4d317f8232dd8a1f3b44d25c04b4a6488a69bfec458'],
		armed24: ['Task13-Increment22-owner-decision-lobby-critical-rx7-with-111', 'a91118554a293bc9e530fdf50d358b8c0fd0c51b1fe28c70e650fb05e8654c85'],
		dormant: ['Task13-Increment22-owner-decision-lobby-critical-rx7-with-111', '511a837d2f8e65d9136b15590be3a483f9eeaf57f96c2b38d8ada56b616d4702'],
	},
];
const digestTranscript = file => {
	const [shipped] = splitProbeTranscripts(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
	const out = new Map();
	for (const m of shipped.matchAll(/D01 (\S+)\n[\s\S]*?DIGEST=([0-9a-f]{64})/g)) out.set(m[1], m[2]);
	return out;
};
// The same transcript read for MEMBERSHIP instead of fingerprints. The pairs= line each digest block
// prints is what lets this suite tell "this population grew" apart from "this population re-fingerprinted
// while carrying the same members" — the two look identical from the digest alone.
const pairsTranscript = file => {
	const [shipped] = splitProbeTranscripts(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
	const out = new Map();
	for (const m of shipped.matchAll(/D01 (\S+)\n([\s\S]*?)DIGEST=[0-9a-f]{64}/g)) {
		const line = /pairs=(.+)$/m.exec(m[2]);
		if (line) out.set(m[1], line[1].split(',').map(s => s.trim()).filter(s => s.length));
	}
	return out;
};
// The RX rows whose hashed EvidenceRef this campaign re-pointed after editing the Shu dispatch case at
// ClientConnection.cs:1004-1010: the Task 14.7 guard added one line and its `default:` arm three more, so
// every cited range below them moved, and LoginPathRegister.cs:99's Rx 780->1764 citation went
// 1841-1843 -> 1842-1845 -> 1845-1848. EvidenceRef is a member field of
// ActivationCandidateSet.MemberIdentity, so any population carrying such a row has to
// re-fingerprint even when nothing about the proposal changed. What re-checks that attribution on every run
// is the assertion below that a digest may move only for a named reason (a member the authorizations gained,
// or this re-pointed citation): the three RX populations carrying row 99 are exactly the ones whose
// fingerprints moved, which is also why the eServer_CHANNEL_INFO_REQ identity change (1979 -> 1811) is
// provably not a fourth cause - it moves no hashed field of any population in this table.
const CITATION_REPOINTED_RX = ['780->1764'];
// Increment 24's packet is the record of the tree this increment started from. It is historical evidence,
// so this suite reads it and never writes it; if it ever stops being readable, the claims below about
// which populations were allowed to move stop being checkable, which is the failure mode worth having.
const ARMED24_ARTIFACT = path.join(ROOT, 'reports', 'Task12', 'Task13', 'Task13_Increment24_ScratchActivationDryRun.md');
const namedByAuthorization = (slug, pair) =>
	(slug === 'rx' ? AUTHORIZED_RX : AUTHORIZED_TX).includes(pair);
check('C05 the seven digests are distinct, member-sensitive, mode-independent and still the measured ones', () => {
	const committed = fs.readFileSync(COMMITTED, 'utf8').replace(/\r\n/g, '\n');
	const [probeShipped, probeScratch] = splitProbeTranscripts(committed);
	const digests = t => [...t.matchAll(/DIGEST=([0-9a-f]{64})/g)].map(m => m[1]);
	const d1 = digests(probeShipped);
	const d2 = digests(probeScratch);
	assert.strictEqual(d1.length, 7, `${d1.length} digests in the shipped transcript`);
	assert.deepStrictEqual(d1, d2, 'a digest moved between the shipped and the scratch build, so it is not a function of the proposal');
	assert.strictEqual(new Set(d1).size, 7, 'two different proposals share a fingerprint');
	const labelled = [...probeShipped.matchAll(/D01 (\S+)\n[\s\S]*?DIGEST=([0-9a-f]{64})/g)].map(m => [m[1], m[2]]);
	assert.strictEqual(labelled.length, 7, `only ${labelled.length} digest blocks were labelled`);
	const map = new Map(labelled);
	assert.deepStrictEqual(labelled, DIGEST_POPULATIONS.map(p => p.today),
		'a published digest or population label moved, so this artifact does not fingerprint the tree it claims to');
	// Each digest block names its members and its permission state; both are re-derived here, from this
	// suite's own authorization and the tool's own scenario records, not from a copy of the transcript.
	const blocks = [...probeShipped.matchAll(/D01 (\S+)\n((?:MEAS {5}.*(?:\n|$))+)/g)].map(m => [m[1], m[2]]);
	assert.strictEqual(blocks.length, 7, `${blocks.length} digest blocks were parseable`);
	const bodyOf = new Map(blocks);
	// The probe prints each set in raw-wire order, which is the KEY for RX and the VALUE for TX, so the
	// presentation cannot be compared as one sorted string for both directions. What the digest section
	// claims is MEMBERSHIP, and that is what is re-derived here.
	const asSet = text => text.split(',').map(s => s.trim()).filter(s => s.length).sort().join(', ');
	const permitted = approval.readStateIn(ROOT).permitted;
	for (const population of DIGEST_POPULATIONS) {
		const [label] = population.today;
		const members = population.members();
		const body = bodyOf.get(label);
		assert.ok(body, `${population.slug} (${label}) has no parseable digest block`);
		const pairsLine = /pairs=(.+)$/m.exec(body);
		assert.ok(pairsLine, `${label} has no pairs= line`);
		assert.strictEqual(asSet(pairsLine[1]), asSet(members.join(', ')), `${label}'s member list is not the set this suite computes for it`);
		const permLine = /permitted=(\d+)\/(\d+)/.exec(body);
		assert.ok(permLine, `${label} has no permitted=k/n line, so its digest cannot be quoted honestly`);
		const k = Number(permLine[1]);
		const n = Number(permLine[2]);
		assert.strictEqual(n, members.length, `${label} fingerprints ${n} members, expected ${members.length}`);
		assert.ok(k <= n, `${label}: permitted=${k}/${n} is not a subset`);
		// A label that names a member count must fingerprint exactly that many. This is the constraint that
		// made the count-bearing authorized labels wrong to keep once a fifth RX row joined the set — the
		// two count-free labels are skipped here by design, and the count-free-ness itself is checked below.
		const counted = /(?:rx|tx)(\d)/.exec(label);
		if (counted) assert.strictEqual(n, Number(counted[1]), `${label} names ${counted[1]} members in its label but fingerprints ${n}`);
		// k is a property of the MEMBERS, not of the label: permission is granted per descriptor and the two
		// authorizations name exactly the mappings they name, so the honest expectation is "k counts the
		// members an owner named in this direction" — never "nothing is permitted", which activation broke,
		// and never "everything matching the label is permitted", which a name-based check would allow.
		const named = members.filter(m => namedByAuthorization(population.direction, m)).length;
		assert.strictEqual(k, named,
			`${label} reports permitted=${k}/${n} but only ${named} of its members are mappings the authorizations name`);
		if (k === n) assert.ok(members.every(m => namedByAuthorization(population.direction, m)),
			`${label} is fully permitted without being fully named by the authorizations`);
		if (population.register === 'rx') assert.strictEqual(k, permitted.rx.length, 'the authorized RX block disagrees with the register');
		if (population.register === 'tx') assert.strictEqual(k, permitted.tx.length, 'the authorized TX block disagrees with the register');
	}
	// The labels the two authorizations put in force carry no member count: the set is whatever the
	// approval lists hold, and the digest is what pins it.
	for (const population of DIGEST_POPULATIONS.filter(p => p.register)) {
		assert.ok(!/(?:rx|tx)\d/.test(population.today[0]),
			`${population.slug} is named after a count again, so it will go stale on the next authorization`);
		assert.strictEqual(population.today[0], population.slug === 'authorized-rx'
			? 'Task13-owner-approved-rx-set' : 'Task13-owner-approved-tx-set', `${population.slug} changed its published label`);
	}
	// Against the Increment 24 tree: the two authorized populations grew by one member each, the three
	// populations carrying the re-pointed Rx 780->1764 citation re-fingerprinted with their membership
	// unchanged, and everything else reproduced byte-for-byte. That is the whole content of "add only the
	// verified pairs required by the observed flow" plus "change nothing else", stated as fingerprints
	// rather than as sentences.
	const armed24 = digestTranscript(ARMED24_ARTIFACT);
	const armed24Pairs = pairsTranscript(ARMED24_ARTIFACT);
	for (const population of DIGEST_POPULATIONS) {
		const want = armed24.get(population.armed24[0]);
		assert.ok(want, `${population.armed24[0]} is absent from the Increment 24 packet, so nothing can be compared against it`);
		assert.strictEqual(want, population.armed24[1], `the Increment 24 packet no longer fingerprints ${population.slug} as it was measured`);
	}
	const widenedVsArmed24 = p => {
		const before = armed24Pairs.get(p.armed24[0]);
		assert.ok(before, `${p.armed24[0]} prints no pairs= line in the Increment 24 packet, so this suite cannot tell a widening from a drift`);
		return p.members().some(m => !before.includes(m));
	};
	const carriesRepointedRow = p => p.direction === 'rx' && p.members().some(m => CITATION_REPOINTED_RX.includes(m));
	const explainableVsArmed24 = DIGEST_POPULATIONS
		.filter(p => widenedVsArmed24(p) || carriesRepointedRow(p)).map(p => p.slug);
	const movedVsArmed24 = DIGEST_POPULATIONS
		.filter(p => p.today[1] !== armed24.get(p.armed24[0])).map(p => p.slug);
	assert.deepStrictEqual(movedVsArmed24, ['authorized-rx', 'authorized-tx', 'refused-rx2', 'lobby-rx6', 'lobby-rx7'],
		`the fingerprints that moved against Increment 24 are ${movedVsArmed24.join(', ')}, which is not what this campaign measured`);
	assert.deepStrictEqual(movedVsArmed24, explainableVsArmed24,
		`the digests that moved (${movedVsArmed24.join(', ')}) are not exactly the populations that gained a member or carry the re-pointed ${CITATION_REPOINTED_RX.join('/')} citation (${explainableVsArmed24.join(', ')}); a digest that moves for a third reason has to be explained, not re-pinned`);
	// Against the dormant tree: the five populations containing a descriptor the authorizations grant moved
	// when activation flipped activationPermission, the divination refusal held, and the other refusal
	// population moved only through the citation above — activation is member-sensitive, and the digest of
	// a set nobody was granted permission for is not an approval.
	const movedVsDormant = DIGEST_POPULATIONS.filter(p => p.dormant[1] !== p.today[1]);
	assert.deepStrictEqual(movedVsDormant.map(p => p.slug),
		['authorized-rx', 'authorized-tx', 'refused-rx2', 'lobby-rx6', 'lobby-tx2', 'lobby-rx7'],
		`the digests that moved against the dormant baseline are ${movedVsDormant.map(p => p.slug).join(', ')}`);
	for (const population of DIGEST_POPULATIONS) {
		const hasAuthorizedMember = population.members().some(m => namedByAuthorization(population.direction, m));
		const moved = population.dormant[1] !== population.today[1];
		assert.strictEqual(moved, hasAuthorizedMember || carriesRepointedRow(population),
			`${population.slug} ${moved ? 'moved' : 'held'} against the dormant baseline but has ${hasAuthorizedMember ? 'an' : 'no'} authorized member and ${carriesRepointedRow(population) ? 'carries' : 'does not carry'} the re-pointed citation`);
	}
	measure(`C05 7 digests re-derived from membership; against Increment 24 ${movedVsArmed24.join(', ')} moved and nothing else did; against the dormant baseline ${movedVsDormant.length} of 7 moved`);
	// Section 2.3 forbids reusing the old six/two digests for the authorized set. The hash covers the
	// label, so distinctness alone is cheap; the load-bearing half is that each of these identities is
	// quoted in exactly one place in the packet, which the digest-block loop above pins membership for.
	const digestOf = slug => map.get(DIGEST_POPULATIONS.find(p => p.slug === slug).today[0]);
	assert.ok(new Set(['authorized-rx', 'lobby-rx6', 'lobby-rx7'].map(digestOf)).size === 3,
		'two RX populations share an identity, so the packet cannot tell the authorized set from a proposal');
	assert.ok(new Set(['authorized-tx', 'lobby-tx2', 'refused-divination-tx1'].map(digestOf)).size === 3,
		'two TX populations share an identity, so the packet cannot tell the authorized set from a proposal');
	measure(`C05 authorized-rx=${digestOf('authorized-rx').slice(0, 12)}… authorized-tx=${digestOf('authorized-tx').slice(0, 12)}… register permitted=${permitted.rx.length}rx/${permitted.tx.length}tx`);
});
check('C06 every E01 source hash in the artifact still matches the file on disk', () => {
	const committed = fs.readFileSync(COMMITTED, 'utf8').replace(/\r\n/g, '\n');
	const lines = [...committed.matchAll(/^MEAS E01 sha256 ([0-9a-f]{64}) {2}(\S+)$/gm)];
	assert.ok(lines.length >= 14, `only ${lines.length} source hashes were published`);
	const seen = new Set();
	for (const [, want, rel] of lines) {
		const file = path.join(ROOT, rel.split('/').join(path.sep));
		assert.ok(fs.existsSync(file), `${rel} is cited by the artifact but is not in the tree`);
		assert.strictEqual(sha(file), want, `${rel} changed after this artifact was generated`);
		seen.add(rel);
	}
	// The packet is an activation packet: it must fingerprint the files the activation edits.
	for (const must of ['R187237OpcodeTable.cs', 'LoginPathRegister.cs', 'Conf.cs']) {
		assert.ok([...seen].some(r => r.endsWith(must)), `the artifact does not hash ${must}`);
	}
	assert.strictEqual(new Set(lines.filter(([, , r]) => r.endsWith('R187237OpcodeTable.cs')).map(m => m[1])).size, 1,
		'the shipped table is published with two different hashes');
	measure(`C06 re-hashed ${seen.size} cited source files against the live tree`);
});

// =========================================================== D — containment

console.log('--- D: the tool cannot reach the tree it is describing');
const toolSrc = fs.readFileSync(DRYRUN, 'utf8');
check('D01 the tool refuses a target that resolves onto the shipped table and re-reads it afterwards', () => {
	assert.ok(/refusing to run the generator over the shipped table/.test(toolSrc),
		'the path guard is gone, so a scratch scenario could edit production');
	assert.ok(/path\.resolve\(target\)\s*===\s*path\.join\(ROOT, SHIPPED_TABLE\)/.test(toolSrc),
		'the guard no longer compares the resolved target with the shipped table path');
	assert.ok(/the shipped table changed during the run/.test(toolSrc),
		'the post-run re-read guard is gone, so a silent write would go unnoticed');
	assert.ok(toolSrc.includes('SHIPPED_TABLE'), 'the tool lost its notion of the shipped path');
});
check('D02 the generator is spawned only over a temp file, with the shipped table never an argument', () => {
	const spawns = [...toolSrc.matchAll(/spawnSync\([^)]*\)/gs)].map(m => m[0]);
	assert.strictEqual(spawns.length, 1, `the tool spawns the generator ${spawns.length} times, expected 1`);
	assert.ok(/\[GENERATOR, target\]/.test(spawns[0]), `unexpected spawn argv: ${spawns[0]}`);
	assert.ok(!/SHIPPED_TABLE\s*\]/.test(spawns[0]), 'the shipped table is passed to the generator as a target');
	const writes = [
		...[...toolSrc.matchAll(/fs\.writeFileSync\(\s*([A-Za-z0-9_.]+)/g)].map(m => m[1]),
		...[...toolSrc.matchAll(/fs\.copyFileSync\(\s*[^,]+,\s*([A-Za-z0-9_.]+)/g)].map(m => m[1]),
	].sort();
	assert.deepStrictEqual(writes, ['emitScratch', 'outPath', 'target'],
		`the tool's write destinations are ${writes.join(', ')}, expected only the scratch file, the emit copy and --out`);
	assert.ok(!writes.includes('SHIPPED_TABLE'), 'the tool writes the shipped table');
	assert.ok(/mkdtempSync\(path\.join\(os\.tmpdir\(\)/.test(toolSrc), 'the scratch files are not under os.tmpdir()');
});
check('D03 the preflight asks the authorization, and refuses a tree armed with a foreign set for real', () => {
	// The preflight is the only thing that stops this tool describing an armed tree with scenarios written
	// for a different one, so its replacement has to stay as sharp as the empty-list check it replaced.
	assert.ok(/require\("\.\/approved_activation_set\.js"\)/.test(toolSrc), 'the tool no longer reads the authorization module');
	assert.ok(/ARMED_OTHER/.test(toolSrc) && /armed with a set the authorization does not describe/.test(toolSrc),
		'the preflight no longer refuses a tree armed with an unauthorized set');
	assert.ok(/expectNotes === "baseline"/.test(toolSrc),
		"S0's expected NOTE count is no longer resolved against the live tree, so a carrying baseline cannot disagree");
	assert.ok(/the mutate hook changed nothing/.test(toolSrc),
		'a mutated scenario could silently become a duplicate of the control');
	assert.ok(toolSrc.includes('const shapeOk'), 'the shape check that makes "matched" mean more than the verdict is gone');
	const armed = runAgainstArmedMirror();
	assert.ok(armed.refused, `the tool accepted a tree armed with 999->998: ${armed.output}`);
	assert.ok(/does not describe|ARMED_OTHER/i.test(armed.output), `the refusal said something else: ${armed.output}`);
});
function runAgainstArmedMirror() {
	// Copy the three tools into a throwaway mirror whose copy of the shipped table approves one pair
	// nobody authorized, and run the tool with ROOT pointing at the mirror. The foreign pair is ADDED to
	// whatever the live lists hold, so the control arms a mirror in either tree state — a dormant one
	// and, after the activation, an armed one. Everything stays inside os.tmpdir().
	const mirror = fs.mkdtempSync(path.join(os.tmpdir(), 'inc24-mirror-'));
	const into = rel => path.join(mirror, rel.split('/').join(path.sep));
	try {
		const live = parseLists(shippedTable).ApprovedRxEntries;
		const livePairs = (pairsOf(live) || []).map(p => {
			const [key, value] = p.split('->').map(Number);
			return { key, value };
		});
		assert.ok(!livePairs.some(p => p.key === 999), 'the shipped RX list already approves the control pair 999->998');
		const armedSource = shippedTable.replace(live,
			() => approval.initializerFor(livePairs.concat([{ key: 999, value: 998 }])));
		assert.ok(armedSource !== shippedTable, 'the arming substitution matched nothing, so this control ran on a dormant mirror');
		fs.mkdirSync(path.dirname(into(approval.TABLE_REL)), { recursive: true });
		fs.writeFileSync(into(approval.TABLE_REL), armedSource);
		for (const rel of [approval.CONF_REL, approval.REGISTER_REL]) {
			fs.mkdirSync(path.dirname(into(rel)), { recursive: true });
			fs.copyFileSync(path.join(ROOT, rel.split('/').join(path.sep)), into(rel));
		}
		fs.mkdirSync(path.join(mirror, 'tools'), { recursive: true });
		for (const f of ['scratch_activation_dryrun.js', 'approved_activation_set.js', 'gen_r187237_opcode_table.js']) {
			fs.copyFileSync(path.join(ROOT, 'tools', f), path.join(mirror, 'tools', f));
		}
		const r = spawn(path.join('tools', 'scratch_activation_dryrun.js'), [], { cwd: mirror, maxBuffer: 8 << 20 });
		return {
			refused: r.status !== 0,
			output: `${r.stdout || ''}\n${r.stderr || ''}`.split('\n').filter(l => l.length).slice(0, 8).join(' / '),
		};
	} finally {
		fs.rmSync(mirror, { recursive: true, force: true });
	}
}
check('D04 no gate is open over an empty list, and the shipped files did not move during this run', () => {
	const conf = fs.readFileSync(CONF_SOURCE, 'utf8');
	// An open gate over an EMPTY approval list is the one configuration that would mean this suite's own
	// tool ran outside its sandbox; a gate open over the authorized set is what the owner asked for.
	const state = approval.readStateIn(ROOT);
	if ((state.rxGate || state.txGate) && !state.rxPairs.length && !state.txPairs.length) {
		assert.fail(`a translation gate is open (${state.rxGate ? 'rx' : ''} ${state.txGate ? 'tx' : ''}) over two empty approval lists`);
	}
	assert.match(conf, /public static bool EnableRxTranslation = (true|false);/,
		'Conf.cs no longer declares the RX gate where the runtime and the authorization reader both look');
	assert.strictEqual(sha(SHIPPED_TABLE), tableHashBefore, 'R187237OpcodeTable.cs changed during the run');
	assert.strictEqual(sha(CONF_SOURCE), confHashBefore, 'Conf.cs changed during the run');
	const after = approval.classify(approval.readStateIn(ROOT));
	assert.strictEqual(after.verdict, stateBefore.verdict, `the tree's activation state moved during the run: ${stateBefore.verdict} -> ${after.verdict}`);
});

// =========================================================== E — the committed artifact

console.log('--- E: the committed markdown is the tool\'s output plus the probe appendix');
check('E01 two renders are byte-identical, so the artifact is reproducible', () => {
	assert.strictEqual(fs.readFileSync(path.join(tmp, 'fresh1.md'), 'utf8'),
		fs.readFileSync(path.join(tmp, 'fresh2.md'), 'utf8'));
});
check('E02 the committed artifact is that render, with only section 7 appended', () => {
	const fresh = fs.readFileSync(path.join(tmp, 'fresh1.md'), 'utf8');
	const committed = fs.readFileSync(COMMITTED, 'utf8').replace(/\r\n/g, '\n');
	assert.ok(committed.startsWith(fresh),
		'the committed artifact is stale or hand-edited — regenerate with tools/run_increment24_scratch_dryrun.sh');
	const appendix = committed.slice(fresh.length);
	assert.ok(appendix.startsWith('\n---\n\n## 7. Part B'), `unexpected appendix: ${appendix.slice(0, 60)}`);
	assert.ok(!/#\s[1-6]\./.test(appendix), 'the appendix repeats a numbered section the tool already renders');
});
check('E03 the committed section 3 table restates this run, cell by cell', () => {
	const committed = fs.readFileSync(COMMITTED, 'utf8').replace(/\r\n/g, '\n');
	const rows = [...committed.matchAll(/^\| (S\d+) \| (.*) \| (.*) \| (\d+) \| (carry|refuse) \| (carry|refuse) \| (yes|no) \| (no|\*\*yes\*\*) \| (\d+) \| (\*\*yes\*\*|no) \|$/gm)];
	assert.strictEqual(rows.length, 12, `${rows.length} scenario rows in section 3`);
	for (const m of rows) {
		const s = byId.get(m[1]);
		const seed = list => (s.mutated ? '(mutated)' : (list.length ? list.join(', ') : 'empty')) + (s.baseline ? ' *(shipped, unseeded)*' : '');
		assert.strictEqual(m[2], seed(s.seeded_rx), `${s.id} seeded RX column`);
		assert.strictEqual(m[3], seed(s.seeded_tx), `${s.id} seeded TX column`);
		assert.strictEqual(Number(m[4]), s.exit, `${s.id} exit column`);
		assert.strictEqual(m[5], s.verdict, `${s.id} verdict column`);
		assert.strictEqual(m[6], s.expect, `${s.id} expected column`);
		assert.strictEqual(m[7], s.target_untouched ? 'yes' : 'no', `${s.id} untouched column`);
		assert.strictEqual(m[8], s.manifest_untouched ? 'no' : '**yes**', `${s.id} manifest column`);
		assert.strictEqual(Number(m[9]), s.note_count, `${s.id} note column`);
		assert.strictEqual(m[10], s.owner_approval_match ? '**yes**' : 'no', `${s.id} authorization column`);
	}
});
check('E04 every markdown table row in the artifact is closed and agrees with its own header', () => {
	// A row missing its trailing pipe renders as prose, so the packet silently loses a column — which is
	// how the section 2 "in the owner's authorized set" column first shipped. Re-checking every table
	// means the next unterminated or wrong-width row cannot reach a report either.
	const committed = fs.readFileSync(COMMITTED, 'utf8').replace(/\r\n/g, '\n');
	let inFence = false;
	let headerCells = null;
	const tables = [];
	let rows = 0;
	for (const line of committed.split('\n')) {
		if (line.startsWith('```')) { inFence = !inFence; headerCells = null; continue; }
		if (inFence || !line.startsWith('|')) { headerCells = null; continue; }
		assert.ok(line.endsWith('|'), `unterminated table row: ${line.slice(0, 96)}`);
		const cells = line.split('|').length - 2;
		if (headerCells === null) { headerCells = cells; tables.push({ header: line, body: [] }); }
		else {
			assert.strictEqual(cells, headerCells, `a row has ${cells} cells but its header has ${headerCells}: ${line.slice(0, 96)}`);
			if (!/^[\s|:-]+$/.test(line)) tables[tables.length - 1].body.push(line);
		}
		rows++;
	}
	// The artifact's own tables, named rather than counted: a third table would mean the render changed
	// shape without this suite being re-pointed, and a missing one would mean the packet lost a section.
	assert.deepStrictEqual(tables.map(t => t.header.split('|')[1].trim()), ['pair', 'id'],
		`the artifact's markdown tables are ${JSON.stringify(tables.map(t => t.header.slice(0, 40)))}`);
	// Section 3's rows are the scenarios, and section 2 has to show every mapping the authorization
	// names as approved — the table a reader actually scans before deciding.
	assert.strictEqual(tables[1].body.length, scenarios.length, `section 3 has ${tables[1].body.length} rows for ${scenarios.length} scenarios`);
	for (const list of [AUTHORIZED_RX, AUTHORIZED_TX]) {
		for (const pair of list) {
			const [key, value] = pair.split('->');
			assert.ok(tables[0].body.some(l => l.includes(`${key} -> ${value}`) && l.trim().endsWith('yes |')),
				`the authorized mapping ${key} -> ${value} is not an authorized-looking row of section 2`);
		}
	}
	measure(`E04 checked ${rows} markdown table rows across ${tables.length} tables (${tables.map(t => t.body.length).join('/')})`);
});
check('E05 both probe transcripts passed, and the counts are the ones this increment measured', () => {
	const committed = fs.readFileSync(COMMITTED, 'utf8').replace(/\r\n/g, '\n');
	const [shipped, scratch] = splitProbeTranscripts(committed);
	const state = approval.readStateIn(ROOT);
	// Measured 2026-11-13 by tools/run_increment25_scratch_dryrun.sh. A probe check appearing or
	// disappearing re-points this line; it is never relaxed to keep a run green.
	//
	// The two numbers are not free, and the closure below says so without a typed constant: the count is
	// whatever the Increment 24 packet measured, plus one B05/B06 line for each pair the authorized set
	// gained, plus one line for each inherited-population pin the probe grew. Both halves move by the
	// same amount, which is the property being asserted — every check Increment 25 added reads the
	// authorization and the register, none of them reads the shipped table's bytes, so an armed tree and a
	// carried scratch tree gain the same coverage.
	const pins = { shipped: 116, scratch: 103 };
	const bannerChecks = body => {
		const b = /ACTIVATION PROBE \((\w+)\) PASSED \((\d+) checks\)/.exec(body);
		assert.ok(b, 'the probe transcript has no green TASK 13 ACTIVATION PROBE banner');
		return [b[1], Number(b[2])];
	};
	const perPair = body => [...body.matchAll(/^PASS B0[56] (?:rx|tx) \d+ ->/gm)].length;
	const inheritedPins = body => [...body.matchAll(/^PASS\s+the six wires the Increment 22 packet enumerated/gm)].length;
	const [priorShipped, priorScratch] = splitProbeTranscripts(
		fs.readFileSync(ARMED24_ARTIFACT, 'utf8').replace(/\r\n/g, '\n'));
	const growth = (perPair(shipped) + inheritedPins(shipped)) - (perPair(priorShipped) + inheritedPins(priorShipped));
	assert.ok(growth > 0, `Increment 25 added no probe coverage (${growth}), which cannot be true of a tree with a new pair`);
	const priorCounts = { shipped: bannerChecks(priorShipped)[1], scratch: bannerChecks(priorScratch)[1] };
	for (const [label, body] of [['shipped', shipped], ['scratch', scratch]]) {
		assert.ok(!/^FAIL/m.test(body), `${label} transcript has FAIL lines`);
		const [mode, count] = bannerChecks(body);
		assert.strictEqual(new RegExp(`TASK 13 ACTIVATION PROBE \\(${label}\\) PASSED`).test(body), true,
			`the ${label} probe banner does not name this campaign's instrument`);
		assert.strictEqual(mode, label, `the ${label} block was produced in ${mode} mode`);
		assert.strictEqual(count, pins[label],
			`the ${label} probe now reports ${count} checks, not the ${pins[label]} this artifact pinned`);
		assert.strictEqual(count, priorCounts[label] + growth,
			`the ${label} count moved by ${count - priorCounts[label]}, which the per-pair and inherited-pin lines (${growth}) do not account for`);
		// The per-pair lines are the authorization's own size, in both modes, and they are what makes the
		// closure above a measurement rather than an arithmetic trick.
		assert.strictEqual(perPair(body), AUTHORIZED_RX.length + AUTHORIZED_TX.length,
			`the ${label} transcript printed ${perPair(body)} per-pair lines, not one per authorized pair`);
		if (label === 'scratch') {
			assert.strictEqual(inheritedPins(body), 3,
				'the scratch run does not pin all three inherited populations, so register growth can go unnoticed');
		}
		assert.ok(new RegExp(`=== scratch activation probe \\(${label}\\) ===`).test(body), `${label} transcript lost its banner`);
	}
	assert.strictEqual(inheritedPins(shipped), inheritedPins(scratch),
		'the two modes pin different numbers of inherited populations, so the closure above is not one growth term');
	// The scratch half proves the DOCUMENTED toolchain reproduces the authorized set, so what it must see
	// is the authorization — not a remembered six.
	const seen = body => {
		const rx = /A01 ApprovedRxEntries has (\d+) entries/.exec(body);
		const tx = /A02 ApprovedTxEntries has (\d+) entries/.exec(body);
		assert.ok(rx && tx, 'the probe no longer reports the compiled list sizes');
		return [Number(rx[1]), Number(tx[1])];
	};
	assert.deepStrictEqual(seen(scratch), [AUTHORIZED_RX.length, AUTHORIZED_TX.length],
		'the armed probe does not see exactly the authorized pairs carried through the generator');
	assert.deepStrictEqual(seen(shipped), [state.rxPairs.length, state.txPairs.length],
		'the shipped probe is not describing the tree this suite is standing in');
	// The guard measurements the owner's section 1 condition rests on, quoted from the program itself.
	assert.ok(/TX mapping chain detected/.test(shipped) && /1555 -> raw 71 is itself a logical key/.test(shipped),
		'the TX chain-guard measurement that justifies excluding 71->914 is gone from the transcript');
	assert.ok(/Ambiguous RX mapping for raw 858/.test(shipped), 'the RX ambiguity guard measurement is gone from the transcript');
	assert.ok(/is 111->720/.test(shipped), 'the check that the candidate set did not widen to the replay\'s 7th pair is gone');
});
check('E06 the artifact still bounds its own claims', () => {
	const committed = fs.readFileSync(COMMITTED, 'utf8').replace(/\r\n/g, '\n');
	// Markdown wraps at ~78 columns, so a claim has to be matched on flowed text rather than a line.
	const flowed = committed.replace(/\s+/g, ' ');
	for (const claim of ['**generation-time** evidence about the toolchain an operator has to use',
		'It is not a runtime test and not client behaviour', 'The shipped table is never a target',
		'not level 5', 'not level 6', 'no client ran', 'It proves',
		'not that R187237 enters the Lobby']) {
		assert.ok(flowed.includes(claim), `the artifact no longer says "${claim}"`);
	}
	for (const claim of ['**S9 is the set being shipped, and it carries.**',
		'**`858 -> 653` is activatable and durable, but it is not derivable from the manifest',
		'**S10 is the finding an operator needs to know: the generator CARRIES a widening.**',
		'**S11 proves the rollback shape carries too**',
		'**S4 carries and is still not shipped.**',
		'but section 4 of the authorization names it unapproved',
		'**S7 and S8 stay fail-closed.**']) {
		assert.ok(flowed.includes(claim), `section 5 no longer makes the finding "${claim}"`);
	}
	// The stale dormancy sentence must not come back: it is false in an armed tree, and an artifact that
	// contradicts the tree it ships in is worse than one that measures it.
	assert.ok(!/Both lists stay empty in the shipped tree/.test(flowed), 'the stale dormancy claim came back');
	assert.ok(!/would then be rejected by the table/.test(committed), 'the disproved claim about 858->653 came back');
});

fs.rmSync(tmp, { recursive: true, force: true });
for (const [status, name] of checks) console.log(`${status}  ${name}`);
console.log(`\n${checks.length - FAILED}/${checks.length} scratch dry-run checks passed`
	+ (process.env.INC24_DRYRUN ? ` (tool: ${process.env.INC24_DRYRUN})` : ' (tool: shipped)')
	+ ` — tree state ${stateBefore.verdict}`);
if (FAILED) process.exitCode = 1;
