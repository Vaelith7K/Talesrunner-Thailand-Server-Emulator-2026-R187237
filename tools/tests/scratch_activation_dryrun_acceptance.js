// Task 13 Increment 22 — acceptance suite for tools/scratch_activation_dryrun.js.
//
// WHY THIS SUITE EXISTS. The dry-run artifact is the half of the owner's decision packet that answers
// "can this set actually be shipped with the toolchain the project documents?", and the digest and
// source-hash half that says "this is exactly the proposal you are approving". Both are generated. A
// generated artifact is evidence only while somebody re-derives it, so this suite re-runs the tool,
// re-parses every pair the record claims was carried, re-computes the published source hashes from the
// live tree, and cross-checks the proposal against the OTHER Increment 22 instrument (the lobby-burst
// replay register) so the two cannot quietly drift apart.
//
// WHAT IS ASSERTED, IN ORDER OF THE FAILURE IT CLOSES:
//   A  the scenario record is whole and internally honest — nine scenarios, every one matched, no
//      partial write, the manifest block never rewritten, note counts as predicted, no temp path leaked;
//   B  the pairs the generator "carried" are re-parsed here out of the emitted C# initialiser and equal
//      the seeded pairs, so a carry-over that silently dropped or re-ordered a pair cannot pass;
//   C  the proposal is the same proposal in both instruments and its four digests are distinct,
//      member-sensitive and mode-independent, and the source hashes in the artifact are the live files;
//   D  the shipped tree stayed dormant and the tool is structurally incapable of touching it;
//   E  the committed markdown is a byte-prefix of a fresh render, the appended probe transcripts are
//      both green, and §3/§5/§6 still restate what was measured.
//
// SAFETY. The tool under test writes only inside os.tmpdir(); this suite writes only inside its own
// temp directory and never passes a repository path as --out except a temp one. The shipped table is
// hashed before and after the run. Nothing here activates a mapping, populates a production approval
// list, opens a translation gate, grants an activation permission, starts a client or a server, opens
// a socket, sends a packet, reads a database or touches Anti-Cheat.
//
// Mutation-control hooks, used by tools/run_increment22_mutation_controls.sh:
//   INC22_DRYRUN=<path>     run a scratch copy of this tool (must sit at <mirror>/tools/);
//   INC22_GENERATOR=<path>  inherited by the tool, so the table generator can be mutated instead.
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
const DRYRUN = process.env.INC22_DRYRUN
	? path.resolve(process.env.INC22_DRYRUN)
	: path.join(ROOT, 'tools', 'scratch_activation_dryrun.js');
const COMMITTED = path.join(ROOT, 'reports', 'Task12', 'Task13', 'Task13_Increment22_ScratchActivationDryRun.md');
const REPLAY_TSV = path.join(ROOT, 'reports', 'Task12', 'Task13', 'Task13_Increment22_LobbyBurstReplay.tsv');
const SHIPPED_TABLE = path.join(ROOT, 'AgentServer', 'AgentServer.Structuring.Opcode', 'R187237OpcodeTable.cs');
const EMPTY_INITIALIZER = 'new List<KeyValuePair<ushort, ushort>>().AsReadOnly()';
const PAIR_LITERAL = /new KeyValuePair<ushort, ushort>\(\s*(\d+)\s*,\s*(\d+)\s*\)/g;

const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const tableHashBefore = sha(SHIPPED_TABLE);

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

function run(args) {
	const r = spawnSync(process.execPath, [DRYRUN, ...args], { encoding: 'utf8', cwd: ROOT, maxBuffer: 64 << 20 });
	if (r.error) throw r.error;
	return r;
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'inc22-dryrun-accept-'));
const first = run(['--json', '--out', path.join(tmp, 'fresh1.md')]);
const second = run(['--json', '--out', path.join(tmp, 'fresh2.md')]);
// The tool is fail-closed: it prints its record and only then exits non-zero when a verdict disagrees
// with its own model of the generator's guards. So a refusal is read as both a finding (A00) and a
// record: the substantive checks still judge what the guard actually did. A suite that crashed instead
// would hide the difference between "the guard changed" and "the harness broke".
let record = { scenarios: [], artifact: '', generator: '' };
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

// =========================================================== A — the scenario record

console.log('--- A: the record says what the guard did, in its own words');
check('A00 the dry-run tool publishes a record on this tree rather than refusing to', () => {
	assert.strictEqual(renderFailure, null, renderFailure || '');
});
check('A01 nine scenarios, S0..S8, each with the fields the artifact prints', () => {
	assert.strictEqual(scenarios.length, 9, `${scenarios.length} scenarios`);
	assert.deepStrictEqual(scenarios.map(s => s.id), ['S0', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8']);
	for (const s of scenarios) {
		for (const field of ['title', 'why', 'verdict', 'expect', 'carried_rx', 'carried_tx']) {
			assert.ok(field in s, `${s.id} has no "${field}" field`);
		}
		assert.ok(s.title.length > 10 && s.why.length > 10, `${s.id} has a stub title or rationale`);
		assert.ok(['carry', 'refuse'].includes(s.verdict), `${s.id} verdict "${s.verdict}"`);
	}
	// The scenario list is a constant in the tool; the ids have to still be the ones it declares.
	const ids = [...fs.readFileSync(DRYRUN, 'utf8').matchAll(/^\s*id:\s*"(S\d)"/gm)].map(m => m[1]);
	assert.deepStrictEqual(ids, scenarios.map(s => s.id), 'the record and the tool disagree about which scenarios ran');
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
check('A03 the verdict split is four carries and five refusals, and exit codes agree', () => {
	const carried = scenarios.filter(s => s.verdict === 'carry').map(s => s.id);
	assert.deepStrictEqual(carried, ['S0', 'S1', 'S3', 'S4'], `carried: ${carried.join(',')}`);
	for (const s of scenarios) {
		assert.strictEqual(s.exit === 0, s.verdict === 'carry', `${s.id} exit ${s.exit} vs ${s.verdict}`);
		assert.ok(s.mutated === (s.id === 'S7' || s.id === 'S8'), `${s.id} mutated flag`);
	}
	const tail = (first.stderr || '').split('\n').filter(l => l.includes('scenarios:'));
	assert.ok(tail.some(l => l.includes('4 carried, 5 refused')), `console summary: ${tail.join(' ')}`);
});
check('A04 note counts are predicted per scenario, and the note names only 858 -> 653', () => {
	assert.deepStrictEqual(scenarios.map(s => [s.id, s.note_count]),
		[['S0', 0], ['S1', 1], ['S2', 1], ['S3', 0], ['S4', 1], ['S5', 0], ['S6', 0], ['S7', 0], ['S8', 0]]);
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
});
check('A05 the refusals are the guards firing, not the tool crashing for another reason', () => {
	const text = id => scenarios.find(s => s.id === id).stdout.join('\n');
	assert.ok(/chains, because 71 is itself an approved key/.test(text('S2')), `S2: ${text('S2')}`);
	assert.ok(/CarryOverError/.test(text('S2')), 'S2 must be a deliberate carry-over refusal, not an unrelated throw');
	assert.ok(/858/.test(text('S5')) && /already approved|duplicate|twice/i.test(text('S5')), `S5: ${text('S5')}`);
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
			assert.ok(!/inc22-dryrun-[A-Za-z0-9]{6}/.test(line), `${s.id} printed an unscrubbed temp directory: ${line}`);
			assert.ok(!/[A-Za-z]:[\\/]/.test(line), `${s.id} printed this checkout's absolute path: ${line}`);
			assert.ok(!/^Node\.js v\d/.test(line), `${s.id} pinned the Node version of one machine: ${line}`);
			if (line.includes('<repo>')) quoted++;
		}
	}
	// A refusal quotes the generator's own file and line; that is the citation the packet rests on, so
	// the placeholder has to be present rather than the path silently dropped.
	assert.ok(quoted >= 4, `only ${quoted} refusal lines kept their <repo>-relative generator citation`);
	// The scratch table the generator wrote is named in every carrying run's "Wrote" line.
	assert.ok(scenarios.some(s => s.stdout.some(l => l.includes('<scratch>\\S1_table.cs') || l.includes('<scratch>/S1_table.cs'))),
		'the carry-over line no longer names the scratch file it wrote');
});

// =========================================================== B — carried pairs re-parsed

console.log('--- B: "carried verbatim" re-measured from the emitted C# initializer');
check('B01 every carrying run re-emits exactly the pairs it was seeded, in seeded order', () => {
	for (const s of scenarios.filter(x => x.verdict === 'carry')) {
		assert.deepStrictEqual(pairsOf(s.carried_rx), s.seeded_rx, `${s.id} RX carried != seeded`);
		assert.deepStrictEqual(pairsOf(s.carried_tx), s.seeded_tx, `${s.id} TX carried != seeded`);
	}
});
check('B02 the control carries the empty initializer, so carrying is not the same as writing', () => {
	const s0 = byId.get('S0');
	assert.strictEqual(s0.carried_rx, EMPTY_INITIALIZER, 'S0 must round-trip an un-activated list unchanged');
	assert.strictEqual(s0.carried_tx, EMPTY_INITIALIZER, 'S0 must round-trip an un-activated list unchanged');
});
check('B03 S1 is the MASTER TASK section 1 set and nothing else; S3/S4 are its documented variants', () => {
	const s1 = byId.get('S1');
	assert.deepStrictEqual(s1.seeded_rx, ['858->653', '1800->1203', '1761->1129', '217->716', '1004->429', '780->1764']);
	assert.deepStrictEqual(s1.seeded_tx, ['815->377', '1555->71']);
	assert.deepStrictEqual(pairsOf(s1.carried_rx), s1.seeded_rx, 'the six RX pairs did not survive the regeneration');
	assert.deepStrictEqual(pairsOf(s1.carried_tx), s1.seeded_tx, 'the two TX pairs did not survive the regeneration');
	assert.ok(!s1.seeded_tx.includes('71->914'), 'the Divination row must not be part of the proposed TX set');
	assert.deepStrictEqual(byId.get('S3').seeded_rx, s1.seeded_rx.filter(p => p !== '858->653'));
	assert.deepStrictEqual(byId.get('S4').seeded_rx, [...s1.seeded_rx, '111->720']);
});
check('B04 a refusal carries nothing: the scratch file still holds exactly what was seeded', () => {
	// A refusal has to leave the file alone, so the lists read back after the throw are the seeded ones.
	// If the generator ever wrote a partial activation this comparison is what catches it.
	for (const s of scenarios.filter(x => x.verdict === 'refuse' && !x.mutated)) {
		assert.deepStrictEqual(pairsOf(s.carried_rx), s.seeded_rx, `${s.id}: the RX list moved on a refusal`);
		assert.deepStrictEqual(pairsOf(s.carried_tx), s.seeded_tx, `${s.id}: the TX list moved on a refusal`);
		assert.ok(!s.carried_rx.includes(EMPTY_INITIALIZER) && !s.carried_tx.includes(EMPTY_INITIALIZER),
			`${s.id}: a refusal cleared the seeded list, which is a partial write`);
	}
	// The mutated refusals have no seeded pairs to compare against; their guard is target_untouched (A02)
	// plus the reader's own inability to find a list, which the record shows as a null.
	assert.strictEqual(byId.get('S7').carried_rx, null, 'S7 deletes ApprovedRxEntries, so the reader must not find one');
	assert.ok(!byId.get('S8').carried_rx.includes('KeyValuePair<ushort, ushort> {'),
		'S8 seeds an array the reader is supposed to reject as unreadable');
});

// =========================================================== C — one proposal, two instruments

console.log('--- C: the proposal is the same proposal, and its fingerprints hold');
check('C01 the RX set S1 seeds is the RX set the lobby-burst register replays', () => {
	assert.deepStrictEqual([...byId.get('S1').seeded_rx].sort(), [...replayCandidateRx].sort(),
		'the dry-run and the replay instrument are reviewing different candidate sets');
});
check('C02 the TX set S1 seeds is the reply set the replay tool resolves against', () => {
	assert.deepStrictEqual([...byId.get('S1').seeded_tx].sort(), [...replayCandidateTx].sort(),
		'the two instruments disagree about which TX replies are proposed');
});
check('C03 both approval lists in the shipped tree are still the empty initializer', () => {
	const lists = parseLists(shippedTable);
	assert.strictEqual(lists.ApprovedRxEntries, EMPTY_INITIALIZER, 'a production RX approval exists');
	assert.strictEqual(lists.ApprovedTxEntries, EMPTY_INITIALIZER, 'a production TX approval exists');
});
check('C04 the four published digests are distinct, member-sensitive and mode-independent', () => {
	const committed = fs.readFileSync(COMMITTED, 'utf8').replace(/\r\n/g, '\n');
	const [probeShipped, probeScratch] = splitProbeTranscripts(committed);
	const digests = t => [...t.matchAll(/DIGEST=([0-9a-f]{64})/g)].map(m => m[1]);
	const d1 = digests(probeShipped);
	const d2 = digests(probeScratch);
	assert.strictEqual(d1.length, 4, `${d1.length} digests in the shipped transcript`);
	assert.deepStrictEqual(d1, d2, 'a digest moved between the dormant and the armed build, so it is not a function of the proposal');
	assert.strictEqual(new Set(d1).size, 4, 'two different proposals share a fingerprint');
	const labelled = [...probeShipped.matchAll(/D01 (\S+)\n[\s\S]*?DIGEST=([0-9a-f]{64})/g)]
		.map(m => [m[1], m[2]]);
	assert.strictEqual(labelled.length, 4, `only ${labelled.length} digest blocks were labelled`);
	const map = new Map(labelled);
	const rx6 = map.get('Task13-Increment22-owner-decision-lobby-critical-rx6');
	const rx7 = map.get('Task13-Increment22-owner-decision-lobby-critical-rx7-with-111');
	assert.ok(rx6 && rx7 && rx6 !== rx7, 'adding one member must change the fingerprint, or it is not a fingerprint');
	// Regression pins: these are the values the owner packet quotes. They are measured by the compiled
	// canonical serializer, so this suite can only require that they did not move.
	assert.deepStrictEqual([...map], [
		['Task13-Increment22-owner-decision-lobby-critical-rx6', '2e7cb3af49f979c1372b0ef8a719e1c4eeca517c399a3f40ae0857c6fc3db606'],
		['Task13-Increment22-owner-decision-lobby-critical-tx2', 'd11adacf0e1d249d4ffa1bdc0660e893e3d65d9415a3b196b009f2b600be293b'],
		['Task13-Increment22-owner-decision-lobby-critical-rx7-with-111', '511a837d2f8e65d9136b15590be3a483f9eeaf57f96c2b38d8ada56b616d4702'],
		['Task13-Increment22-owner-decision-excluded-divination-tx1', '0481f8355ac73644e908218519bb9d47147386d8dc5c6405b8039d9da3993ff0'],
	]);
	const pairsLines = [...probeShipped.matchAll(/pairs=(.+)$/gm)].map(m => m[1].trim());
	const byKey = list => list.slice().sort((a, b) => Number(a.split('->')[0]) - Number(b.split('->')[0])).join(', ');
	assert.strictEqual(pairsLines[0], byKey(byId.get('S1').seeded_rx),
		`the digest section's rx6 member list is not the proposal: ${pairsLines[0]}`);
	assert.strictEqual(pairsLines[1], byKey(byId.get('S1').seeded_tx),
		`the tx2 digest is not over the two proposed reply pairs: ${pairsLines[1]}`);
	assert.strictEqual(pairsLines[2], byKey(byId.get('S4').seeded_rx),
		`the rx7 digest is not over the S4 set: ${pairsLines[2]}`);
	assert.strictEqual(pairsLines[3], '71->914', 'the excluded pair must still be fingerprinted so the packet can name it');
});
check('C05 every E01 source hash in the artifact still matches the file on disk', () => {
	const committed = fs.readFileSync(COMMITTED, 'utf8').replace(/\r\n/g, '\n');
	const lines = [...committed.matchAll(/^MEAS E01 sha256 ([0-9a-f]{64}) {2}(\S+)$/gm)];
	assert.ok(lines.length >= 10, `only ${lines.length} source hashes were published`);
	const seen = new Set();
	for (const [, want, rel] of lines) {
		const file = path.join(ROOT, rel.split('/').join(path.sep));
		assert.ok(fs.existsSync(file), `${rel} is cited by the artifact but is not in the tree`);
		assert.strictEqual(sha(file), want, `${rel} changed after this artifact was generated`);
		seen.add(rel);
	}
	assert.ok([...seen].some(r => r.endsWith('R187237OpcodeTable.cs')), 'the decision packet must hash the table it would edit');
	assert.strictEqual(new Set([...committed.matchAll(/^MEAS E01 sha256 ([0-9a-f]{64}) {2}AgentServer\/AgentServer\.Structuring\.Opcode\/R187237OpcodeTable\.cs$/gm)].map(m => m[1])).size, 1,
		'the shipped table is published with two different hashes');
	measure(`C05 re-hashed ${seen.size} cited source files against the live tree`);
});

function splitProbeTranscripts(committed) {
	const at = committed.indexOf('## 7. Part B');
	assert.ok(at >= 0, 'the committed artifact has no probe section');
	const blocks = committed.slice(at).split('```text').slice(1).map(b => b.split('```')[0]);
	assert.strictEqual(blocks.length, 2, `${blocks.length} probe transcripts, expected one per mode`);
	return blocks;
}

// =========================================================== D — dormancy and containment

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
check('D03 the tool aborts its own scenarios if the shipped tree ever stops being dormant', () => {
	assert.ok(/is not empty in[\s\S]{0,120}re-read the scenarios/.test(toolSrc),
		'the preflight that pins the scenarios to an empty shipped list is gone');
	assert.ok(/the mutate hook changed nothing/.test(toolSrc),
		'a mutated scenario could silently become a duplicate of the control');
	assert.ok(toolSrc.includes('const shapeOk'), 'the shape check that makes "matched" mean more than the verdict is gone');
});
check('D04 gates closed, permissions false, and the shipped table did not move during this run', () => {
	const conf = fs.readFileSync(path.join(ROOT, 'AgentServer', 'AgentServer', 'Conf.cs'), 'utf8');
	assert.ok(/EnableRxTranslation = false/.test(conf) && /EnableTxTranslation = false/.test(conf), 'a translation gate is open');
	assert.strictEqual(sha(SHIPPED_TABLE), tableHashBefore, 'R187237OpcodeTable.cs changed during the run');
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
		'the committed artifact is stale or hand-edited — regenerate with tools/run_increment22_scratch_dryrun.sh');
	const appendix = committed.slice(fresh.length);
	assert.ok(appendix.startsWith('\n---\n\n## 7. Part B'), `unexpected appendix: ${appendix.slice(0, 60)}`);
	assert.ok(!/#\s[1-6]\./.test(appendix), 'the appendix repeats a numbered section the tool already renders');
});
check('E03 the committed section 3 table restates this run, cell by cell', () => {
	const committed = fs.readFileSync(COMMITTED, 'utf8').replace(/\r\n/g, '\n');
	const rows = [...committed.matchAll(/^\| (S\d) \| (.*) \| (.*) \| (\d+) \| (carry|refuse) \| (carry|refuse) \| (yes|no) \| (no|\*\*yes\*\*) \| (\d+) \|$/gm)];
	assert.strictEqual(rows.length, 9, `${rows.length} scenario rows in section 3`);
	for (const m of rows) {
		const s = byId.get(m[1]);
		const seed = list => (s.mutated ? '(mutated)' : (list.length ? list.join(', ') : 'empty'));
		assert.strictEqual(m[2], seed(s.seeded_rx), `${s.id} seeded RX column`);
		assert.strictEqual(m[3], seed(s.seeded_tx), `${s.id} seeded TX column`);
		assert.strictEqual(Number(m[4]), s.exit, `${s.id} exit column`);
		assert.strictEqual(m[5], s.verdict, `${s.id} verdict column`);
		assert.strictEqual(m[6], s.expect, `${s.id} expected column`);
		assert.strictEqual(m[7], s.target_untouched ? 'yes' : 'no', `${s.id} untouched column`);
		assert.strictEqual(m[8], s.manifest_untouched ? 'no' : '**yes**', `${s.id} manifest column`);
		assert.strictEqual(Number(m[9]), s.note_count, `${s.id} note column`);
	}
});
check('E04 both probe transcripts passed, and the counts are the ones this increment measured', () => {
	const committed = fs.readFileSync(COMMITTED, 'utf8').replace(/\r\n/g, '\n');
	const [shipped, scratch] = splitProbeTranscripts(committed);
	for (const [label, body, count] of [['shipped', shipped, 61], ['scratch', scratch, 56]]) {
		assert.ok(!/^FAIL/m.test(body), `${label} transcript has FAIL lines`);
		assert.ok(body.includes(`INCREMENT 22 ACTIVATION PROBE (${label}) PASSED (${count} checks)`),
			`the ${label} probe no longer reports ${count} checks: ${body.split('\n').filter(l => l.includes('PASSED')).join(' / ')}`);
		assert.ok(new RegExp(`=== scratch activation probe \\(${label}\\) ===`).test(body), `${label} transcript lost its banner`);
	}
	// The armed half is the one that proves the carried set is boot-safe.
	assert.ok(/A01 ApprovedRxEntries has 6 entries/.test(scratch), 'the armed probe does not see the six carried pairs');
	assert.ok(/A02 ApprovedTxEntries has 2 entries/.test(scratch), 'the armed probe does not see the two carried replies');
	assert.ok(/A01 ApprovedRxEntries has 0 entries/.test(shipped), 'the dormant probe is not describing the shipped tree');
	assert.ok(/the real TX guard/.test(shipped) && /Ambiguous RX mapping for raw 858/.test(shipped),
		'the guard measurements that justify excluding 71->914 are gone from the transcript');
});
check('E05 the artifact still bounds its own claims', () => {
	const committed = fs.readFileSync(COMMITTED, 'utf8').replace(/\r\n/g, '\n');
	// Markdown wraps at ~78 columns, so a claim has to be matched on flowed text rather than a line.
	const flowed = committed.replace(/\s+/g, ' ');
	for (const claim of ['**generation-time** evidence', 'is not an activation, not a runtime test and not client behaviour',
		'Both lists stay empty in the shipped tree', 'not level 6', 'no client ran',
		'shipped table is never a target', 'It proves', 'not that R187237 enters the Lobby']) {
		assert.ok(flowed.includes(claim), `the artifact no longer says "${claim}"`);
	}
	assert.ok(/S1 carries, and the only thing it produces is a note/.test(committed),
		'section 5 lost the finding that this increment exists to make');
	assert.ok(!/would then be rejected by the table/.test(committed),
		'the disproved claim about 858->653 came back');
});

fs.rmSync(tmp, { recursive: true, force: true });
for (const [status, name] of checks) console.log(`${status}  ${name}`);
console.log(`\n${checks.length - FAILED}/${checks.length} scratch dry-run checks passed`
	+ (process.env.INC22_DRYRUN ? ` (tool: ${process.env.INC22_DRYRUN})` : ' (tool: shipped)'));
if (FAILED) process.exitCode = 1;
