// Task 13 Increment 25 — acceptance suite for tools/activation_validate.js, the instrument that answers
// the campaign's ten activation validations.
//
// WHY THIS SUITE EXISTS. The validator is the last thing standing between a set of files and a report
// that says "the ten validations passed, activate". Everything upstream of it is already tested — the
// authorization module by approved_activation_set_acceptance.js, the generator by the carryover suite,
// the resolvers and the digests by the compiled probe. The validator itself had no test, and an untested
// judge is worse than an untested tool: a validator that always printed PASS would make this whole
// increment look complete. So every check below either (a) proves a validation row reads the line it
// claims to read, by removing or falsifying exactly that line and requiring THAT row to go red, or
// (b) proves the row cannot be satisfied by the instrument's own invention.
//
// WHERE THE EVIDENCE IN HERE COMES FROM. The probe transcript is not typed in. It is cut out of the
// committed dry-run artifact (reports/Task12/Task13/Task13_Increment25_ScratchActivationDryRun.md §7.1
// and §7.2), which holds verbatim program output from a real compiled run — so the digests, PASS lines
// and labels this suite manipulates are the shipped ones, and the suite follows them when they are
// regenerated. The scenario record is produced by running tools/scratch_activation_dryrun.js --json
// itself. Only the suites list is a fixture, because all that row reads is a name, an exit code and a
// footer string; every entry says "fixture" in its name so nobody mistakes it for a recorded run.
//
// WHAT A FIXTURE HERE IS NOT. This suite never becomes evidence about the tree. The committed validation
// artifact is written by tools/run_increment25_validation.sh, which compiles and runs the
// probe in the same process tree it hashes at the end. This suite proves the coupling — "if the probe
// line is gone, V05 goes red" — and the runner proves the lines came from a real run. Both are needed,
// neither substitutes for the other, and V03 refuses to run at all without --probe, so a digest can
// never be invented here or in a report.
//
// MIRROR CHECKS. Three small mirrors (only the files the validator reads, copied into temp) hold the
// states an activation can put the tree in: the authorized set armed, an armed tree with one
// unapproved pair added, and an armed tree carrying the excluded Divination row. Those are the only
// states in which V06's and V07's "is it live?" predicates can be exercised at all — the shipped tree
// carries no pair either row refuses, so a check that ran only there would pass even if the predicate
// were deleted. V01 is deliberately NOT asserted green in a mirror: half of V01 is a repository read and
// a temp directory is not a checkout, so the mirror assertions read V01's evidence for the classification
// and put the load-bearing claim on the rows that read only bytes.
//
// SAFETY. Reads the shipped tree, writes only inside its own temp directories. Activates nothing, opens
// no gate outside a mirror, grants no permission outside a mirror, compiles nothing, starts no client or
// server, opens no socket, sends no packet, reads no database, touches no Anti-Cheat, no credential.
//
// Usage: node tools/tests/activation_validate_acceptance.js
//   INC25_VALIDATE=<path>  exercise a different copy of the validator (a mutation-control mirror).
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const VALIDATOR = process.env.INC25_VALIDATE
	? path.resolve(process.env.INC25_VALIDATE)
	: path.join(ROOT, 'tools', 'activation_validate.js');
const VALIDATOR_REL = path.relative(ROOT, VALIDATOR).split(path.sep).join('/');
const ARTIFACT_REL = 'reports/Task12/Task13/Task13_Increment25_ScratchActivationDryRun.md';
const approval = require(path.join(ROOT, 'tools', 'approved_activation_set.js'));
const TABLE_REL = approval.TABLE_REL;
const CONF_REL = approval.CONF_REL;
const REGISTER_REL = approval.REGISTER_REL;
const CONN_REL = 'AgentServer/AgentServer.Network.Connection/ClientConnection.cs';
const OPCODES_REL = 'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs';
const GENERATOR_REL = 'tools/gen_r187237_opcode_table.js';
const AUTHORITY_REL = 'tools/approved_activation_set.js';
const DRYRUN_REL = 'tools/scratch_activation_dryrun.js';
const AUTH_RX = 'Task13-owner-approved-rx-set';
const AUTH_TX = 'Task13-owner-approved-tx-set';
const RX6 = 'Task13-Increment22-owner-decision-lobby-critical-rx6';
// Every file this suite is only allowed to READ. Re-hashed at the end.
const GUARDED = [TABLE_REL, CONF_REL, REGISTER_REL, CONN_REL, OPCODES_REL, GENERATOR_REL, AUTHORITY_REL,
	DRYRUN_REL, ARTIFACT_REL, VALIDATOR_REL, 'tools/run_increment25_validation.sh'];
const abs = rel => path.join(ROOT, rel.split('/').join(path.sep));
const sha = rel => crypto.createHash('sha256').update(fs.readFileSync(abs(rel))).digest('hex');
const readRel = rel => fs.readFileSync(abs(rel), 'utf8').replace(/\r\n/g, '\n');
const before = new Map(GUARDED.map(rel => [rel, sha(rel)]));

let checks = 0;
let failed = 0;
const problems = [];
function ok(cond, label, detail) {
	checks++;
	if (cond) console.log(`PASS ${label}`);
	else {
		failed++;
		problems.push(label);
		console.log(`FAIL ${label}${detail ? ` -- ${detail}` : ''}`);
	}
}

// ---------------------------------------------------------------- the inputs a real run hands over

// The transcript blocks are the verbatim §7.1/§7.2 program output committed beside this suite.
function transcriptFrom(heading) {
	const md = readRel(ARTIFACT_REL);
	const at = md.indexOf(heading);
	if (at < 0) throw new Error(`${ARTIFACT_REL} no longer carries "${heading}"`);
	const open = md.indexOf('```', at);
	const close = md.indexOf('```', open + 3);
	if (open < 0 || close < 0) throw new Error(`unterminated transcript fence after "${heading}"`);
	return md.slice(open + 3, close).replace(/^\n/, '').replace(/\n$/, '');
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inc25-validate-'));
const write = (name, text) => { const p = path.join(dir, name); fs.writeFileSync(p, text); return p; };
const digestOf = (text, label) => {
	const m = new RegExp(`MEAS D01 ${label}\\n(?:MEAS [^\\n]*\\n)*?MEAS     DIGEST=([0-9a-f]{64})`).exec(text);
	if (!m) throw new Error(`no ${label} digest in the fixture transcript`);
	return m[1];
};

const baseShipped = transcriptFrom('### 7.1 compiled against');
const baseScratch = transcriptFrom('### 7.2 compiled against');
ok(/^MEAS D01 Task13-owner-approved-rx-set/m.test(baseShipped),
	'A01 the committed artifact carries a shipped-mode transcript with the authorized RX-set block');
ok(/^MEAS D01 Task13-owner-approved-tx-set/m.test(baseShipped), 'A02 and the authorized TX-set block');
ok(/PASSED \(\d+ checks\)/.test(baseShipped) && !/^FAIL /m.test(baseShipped),
	'A03 the transcript this suite tampers with is a green probe run, not a partial write');
ok(digestOf(baseShipped, AUTH_RX) !== digestOf(baseShipped, RX6),
	'A04 the authorized-RX digest in it is not the inherited six-RX digest, which is the fact V03 is asked to hold');

// A real scenario record, from the real tool, over the real tree.
const dry = spawnSync(process.execPath, [abs(DRYRUN_REL), '--json'], { encoding: 'utf8', cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
if (dry.status !== 0) throw new Error(`${DRYRUN_REL} --json exited ${dry.status}: ${(dry.stderr || '').slice(0, 400)}`);
const baseRecord = JSON.parse(dry.stdout);
ok(baseRecord.scenarios.length === 12 && baseRecord.scenarios.every(s => s.matched),
	`A05 the dry-run tool produced a complete 12-scenario record for the validator to read (${baseRecord.scenarios.length} scenarios)`);

// The suites list is the one fixture input: the row under test reads a name, an exit code and a footer.
const baseSuites = ['authorization-module', 'dry-run-instrument', 'approval-carryover', 'lobby-burst-replay',
	'lobby-reply-side', 'citation-integrity'].map(name => ({ name, exit: 0, footer: `fixture footer for ${name} (not a recorded run)` }));

const PROBE = write('probe_shipped.txt', baseShipped);
const PROBE_SCRATCH = write('probe_scratch.txt', baseScratch);
const RECORD = write('record.json', JSON.stringify(baseRecord, null, 1));
const SUITES = write('suites.json', JSON.stringify(baseSuites, null, 1));

function runValidator(overrides, root) {
	const o = Object.assign({ probe: PROBE, scratch: PROBE_SCRATCH, suites: SUITES, record: RECORD }, overrides || {});
	const args = [root ? path.join(root, 'tools', 'activation_validate.js') : VALIDATOR];
	if (o.probe) args.push('--probe', o.probe);
	if (o.scratch) args.push('--probe-scratch', o.scratch);
	if (o.suites) args.push('--suites', o.suites);
	if (o.record) args.push('--record', o.record);
	if (o.out) args.push('--out', o.out);
	if (o.json) args.push('--json');
	const r = spawnSync(process.execPath, args, { encoding: 'utf8', cwd: root || ROOT, maxBuffer: 32 * 1024 * 1024 });
	let payload = null;
	try { payload = JSON.parse(r.stdout); } catch (e) { /* a crash or the text render; reported by the check */ }
	return {
		status: r.status,
		stdout: r.stdout || '',
		stderr: r.stderr || '',
		payload,
		rows: payload && Array.isArray(payload.validations)
			? Object.fromEntries(payload.validations.map(v => [v.id, v])) : null,
		verdictOf(id) { return this.rows && this.rows[id] ? this.rows[id].verdict : null; },
		evidenceOf(id) { return (this.rows && this.rows[id] ? this.rows[id].evidence : []) || []; },
	};
}

// ---------------------------------------------------------------- B — the baseline is honest

const live = approval.classify(approval.readStateIn(ROOT));
const base = runValidator({ json: true });
ok(base.status === 0 && base.payload, `B01 the validator runs clean on faithful evidence (exit ${base.status})${base.status ? ` — ${(base.stderr || '').slice(0, 300)}` : ''}`);
ok(base.rows && Object.keys(base.rows).length === 10, `B02 all ten validations were evaluated (${base.rows ? Object.keys(base.rows).length : 0})`);
ok(base.rows && Object.values(base.rows).every(r => r.verdict === 'PASS' || r.verdict === 'FINDING'),
	`B03 no row is FAIL on faithful evidence (${Object.entries(base.rows || {}).filter(([, r]) => r.verdict === 'FAIL').map(([id]) => id).join(',') || 'none failed'})`);
ok(base.verdictOf('V08') === 'FINDING',
	`B04 V08 is a FINDING and never a PASS: the 363 premise is false in the source, and a green row here would be the failure mode this campaign exists to prevent (got ${base.verdictOf('V08')})`);
ok(base.payload && base.payload.verdict === 'ACTIVABLE-WITH-FINDINGS',
	`B05 the overall verdict carries that finding instead of hiding it (${base.payload ? base.payload.verdict : 'missing'})`);
ok(base.evidenceOf('V08').some(l => /Opcodes\.cs: eServer_KICK_PLAYER_REQ = 363/.test(l)),
	'B06 V08 resolves the opcode name to its number out of Opcodes.cs, so the numeric-literal grep that misses the real dispatch cannot decide this row');
const kickLine = base.evidenceOf('V08').find(l => /case label at line/.test(l)) || '';
ok(/case label at line\(s\) \d+ — unconditional/.test(kickLine),
	`B07 and it cites the dispatch by line number in the qualified-enum form the source uses (${kickLine.trim().slice(0, 120) || 'no such line'})`);
ok(base.evidenceOf('V01').some(l => /^sha256 [0-9a-f]{64}  /.test(l)),
	'B08 V01 publishes a hash per activation target, so the "before" state is checkable after the fact');
ok(base.evidenceOf('V03').some(l => l.includes(digestOf(baseShipped, AUTH_RX))),
	'B09 V03 quotes the AUTH_RX digest out of the transcript rather than computing one');
ok(base.payload && base.payload.digests.authorizedRx.digest === digestOf(baseShipped, AUTH_RX)
	&& base.payload.digests.authorizedTx.digest === digestOf(baseShipped, AUTH_TX),
	'B10 the JSON payload carries both transcript digests unchanged');
ok(base.evidenceOf('V04').filter(l => /^green /.test(l)).length === baseSuites.length,
	`B11 every suite handed to V04 is listed by name (${base.evidenceOf('V04').filter(l => /^green /.test(l)).length}/${baseSuites.length})`);
ok(base.evidenceOf('V01').some(l => l.includes(`approval state: ${live.verdict}`)),
	`B12 V01 reports the state the authorization module reads from the same bytes (${live.verdict})`);

// ---------------------------------------------------------------- C — tamper controls, one row each
//
// Each control falsifies ONE piece of evidence and requires the ONE validation that reads it to go red
// while the named neighbours stay green. A control that turns everything red proves the validator
// noticed nothing in particular; a control that leaves its row green proves the row was decorative.

function tamper(label, want, keepGreen, inputs) {
	const r = runValidator(Object.assign({ json: true }, inputs));
	ok(r.verdictOf(want) === 'FAIL', `${label} — ${want} goes FAIL (got ${r.verdictOf(want)})`);
	ok(r.status === 1 && r.payload && r.payload.verdict === 'DO-NOT-ACTIVATE',
		`${label} — and the process refuses the activation (exit ${r.status}, ${r.payload ? r.payload.verdict : 'unparsable'})`);
	const red = (keepGreen || []).filter(id => r.verdictOf(id) !== 'PASS');
	ok(red.length === 0, `${label} — the coupling is specific, not global (${keepGreen.join(',')} still PASS${red.length ? `, but ${red.join(',')} moved` : ''})`);
	return r;
}
const swapDigest = (text, fromLabel, toLabel) => text.replace(
	new RegExp(`(MEAS D01 ${fromLabel}\\n(?:MEAS [^\\n]*\\n)*?MEAS     DIGEST=)[0-9a-f]{64}`),
	`$1${digestOf(text, toLabel)}`);
const dropBlock = (text, label) => {
	const next = text.replace(new RegExp(`MEAS D01 ${label}\\n(?:MEAS [^\\n]*\\n){4}`), '');
	assert.notStrictEqual(next, text, `the fixture transcript no longer holds a 4-line ${label} block`);
	return next;
};
const dropLine = (text, re) => {
	const next = text.replace(re, '');
	assert.notStrictEqual(next, text, `the fixture transcript no longer matches ${re}`);
	return next;
};

tamper('C01 deleting the authorized RX digest block', 'V03', ['V05', 'V06'],
	{ probe: write('probe_drop_authrx.txt', dropBlock(baseShipped, AUTH_RX)) });

const reused = write('probe_reuse.txt', swapDigest(baseShipped, AUTH_RX, RX6));
ok(digestOf(fs.readFileSync(reused, 'utf8'), AUTH_RX) === digestOf(baseShipped, RX6),
	'C02a the control really put the inherited six-RX digest on the authorized RX label');
tamper('C02 reusing an inherited digest for the expanded set', 'V03', ['V05', 'V07'], { probe: reused });

tamper('C03 the scratch compile disagrees with the shipped compile', 'V03', ['V05'],
	{ scratch: write('probe_scratch_drift.txt', swapDigest(baseScratch, AUTH_RX, RX6)) });

tamper('C04 the TX chain guard never reported building the authorized map', 'V05', ['V06', 'V07'],
	{ probe: write('probe_no_c04.txt', dropLine(baseShipped, /^PASS C04 [^\n]*\n/m)) });

tamper('C05 the Divination collision was never thrown by the real guard', 'V06', ['V05', 'V07'],
	{ probe: write('probe_no_c07.txt', dropLine(baseShipped, /^PASS C07 [^\n]*\n/m)) });

tamper('C06 the on-disk membership check disappeared from the transcript', 'V07', ['V05', 'V06'],
	{ probe: write('probe_no_f04.txt', dropLine(baseShipped, /^PASS F04 [^\n]*\n/m)) });

const noProbe = runValidator({ json: true, probe: null });
ok(noProbe.verdictOf('V03') === 'FAIL' && noProbe.status === 1,
	`C07 with no --probe transcript V03 fails instead of inventing a digest (got ${noProbe.verdictOf('V03')})`);
ok(noProbe.payload && noProbe.payload.digests && noProbe.payload.digests.authorizedRx === null,
	'C08 and the published payload carries no digest at all in that case — nothing was computed in JavaScript');

tamper('C09 one suite exited non-zero', 'V04', ['V02', 'V09'], {
	suites: write('suites_red.json', JSON.stringify(baseSuites.map((s, i) => (i === 2
		? Object.assign({}, s, { exit: 1, footer: 'fixture: this suite failed' }) : s)), null, 1)),
});
tamper('C10 too few suites to call it a regression sweep', 'V04', ['V02'],
	{ suites: write('suites_short.json', JSON.stringify(baseSuites.slice(0, 3), null, 1)) });

const mismatch = JSON.parse(JSON.stringify(baseRecord));
mismatch.scenarios[4].matched = false;
tamper('C11 a scenario disagreed with the tool model', 'V04', ['V09'],
	{ record: write('record_mismatch.json', JSON.stringify(mismatch, null, 1)) });

const noS9 = JSON.parse(JSON.stringify(baseRecord));
noS9.scenarios = noS9.scenarios.filter(s => s.id !== 'S9');
// V04 legitimately moves here as well: a record with eleven scenarios is not the twelve-scenario run
// section 2.4 asked for, so both rows have an opinion about a truncated record.
tamper('C12 the S9 record (the authorized set) is missing from the dry-run output', 'V09', ['V05'],
	{ record: write('record_no_s9.json', JSON.stringify(noS9, null, 1)) });

const s9Foreign = JSON.parse(JSON.stringify(baseRecord));
s9Foreign.scenarios.find(s => s.id === 'S9').owner_approval_match = false;
tamper('C13 the set the dry-run carried is not the authorized set', 'V09', ['V04'],
	{ record: write('record_s9_foreign.json', JSON.stringify(s9Foreign, null, 1)) });

const s9NoNote = JSON.parse(JSON.stringify(baseRecord));
s9NoNote.scenarios.find(s => s.id === 'S9').note_count = 0;
tamper('C14 the NOTE the owner accepted for 858 -> 653 vanished from the record', 'V09', ['V04'],
	{ record: write('record_s9_nonote.json', JSON.stringify(s9NoNote, null, 1)) });

// ---------------------------------------------------------------- D — the rendered artifact

const mdOne = path.join(dir, 'artifact_one.md');
const mdTwo = path.join(dir, 'artifact_two.md');
const first = runValidator({ out: mdOne });
const mdText = fs.existsSync(mdOne) ? fs.readFileSync(mdOne, 'utf8') : '';
ok(first.status === 0 && mdText.length > 2000, `D01 --out wrote the artifact (${mdText.length} bytes, exit ${first.status})`);
ok(/\|\s*V01\b[\s\S]*\|\s*V10\b/.test(mdText), 'D02 the table has a row for every validation, V01 through V10');
ok(mdText.includes('| V08 |') && /## Findings the owner has to rule on/.test(mdText) && /V08/.test(mdText.split('## Findings')[1] || ''),
	'D03 the 363 finding is rendered in its own section, not folded into a PASS');
const leaked = [dir, ROOT, os.tmpdir(), process.cwd()].filter(p => p && mdText.includes(p));
ok(leaked.length === 0, `D04 no machine-relative path leaked into the artifact (${leaked.join(', ') || 'clean'})`);
ok(!/[A-Za-z]:[\\/](?:Users|Program Files)/.test(mdText), 'D05 and neither a Windows user path nor an absolute temp path, so a re-run diffs clean');
const second = runValidator({ out: mdTwo });
ok(second.status === 0 && fs.readFileSync(mdTwo, 'utf8') === mdText,
	`D06 running the validator twice produces the same document byte for byte (${second.status === 0 ? 'identical' : `exit ${second.status}`})`);
const textRun = runValidator({});
ok(/^OVERALL: ACTIVABLE-WITH-FINDINGS/m.test(textRun.stdout) && /^V08 FINDING/m.test(textRun.stdout),
	'D07 the human-readable mode prints the same verdict the JSON mode publishes');

// ---------------------------------------------------------------- E — the three states only a mirror can show

const MIRROR_FILES = [TABLE_REL, CONF_REL, REGISTER_REL, CONN_REL, OPCODES_REL, GENERATOR_REL, AUTHORITY_REL, ARTIFACT_REL];
// Recorded by makeMirror, asserted by E12: which way each gate had to move for each mirror.
const gateMoves = [];
function makeMirror(kind) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'inc25-validate-mirror-'));
	for (const rel of MIRROR_FILES) {
		const to = path.join(root, rel.split('/').join(path.sep));
		fs.mkdirSync(path.dirname(to), { recursive: true });
		fs.copyFileSync(abs(rel), to);
	}
	fs.copyFileSync(VALIDATOR, path.join(root, 'tools', 'activation_validate.js'));
	const tablePath = path.join(root, TABLE_REL.split('/').join(path.sep));
	const confPath = path.join(root, CONF_REL.split('/').join(path.sep));
	const regPath = path.join(root, REGISTER_REL.split('/').join(path.sep));
	const rx = approval.APPROVED_RX.slice();
	const tx = approval.APPROVED_TX.slice();
	if (kind === 'foreign') rx.push({ key: 1004, value: 429 });
	if (kind === 'divination') tx.push({ key: 71, value: 914 });
	// Declaration-anchored, because in a dormant tree both lists hold the identical empty initializer and
	// a plain string replace would arm both on the first pass and find nothing on the second.
	const shippedTable = fs.readFileSync(tablePath, 'utf8');
	let table = shippedTable;
	for (const [name, pairs] of [['ApprovedRxEntries', rx], ['ApprovedTxEntries', tx]]) {
		const from = `${approval.DECLARATION} ${name} = ${approval.parseList(shippedTable, name).initializer}`;
		const to = `${approval.DECLARATION} ${name} = ${approval.initializerFor(pairs)}`;
		if (from === to) continue;
		assert.ok(table.includes(from), `the ${kind} mirror cannot find the ${name} declaration`);
		table = table.split(from).join(to);
	}
	fs.writeFileSync(tablePath, table);
	let conf = fs.readFileSync(confPath, 'utf8');
	// Anchored on the whole declaration, not on `EnableRxTranslation\s*=\s*false`: the XML doc comment
	// above each gate contains the sentence "Set EnableRxTranslation=true in settings.ini", and a loose
	// replace edits the comment and leaves the gate closed. All three mirrors below need BOTH gates open,
	// because that is the state the activation shipped — so the loop normalizes each gate to open from
	// whichever polarity it finds and records which way it moved. Recording the move is the point: a mirror
	// that silently relied on the shipped polarity would never exercise the gate predicate at all, which is
	// exactly the stale-dormancy assumption this loop carried before Increment 24 armed the tree.
	for (const key of ['EnableRxTranslation', 'EnableTxTranslation']) {
		const closed = `public static bool ${key} = false;`;
		const open = `public static bool ${key} = true;`;
		if (conf.includes(open)) { gateMoves.push(`${kind}.${key}: shipped open`); continue; }
		assert.ok(conf.includes(closed), `the ${kind} mirror has no "${closed}" declaration`);
		conf = conf.split(closed).join(open);
		gateMoves.push(`${kind}.${key}: closed -> open`);
	}
	fs.writeFileSync(confPath, conf);
	const predicate = [
		'\tprivate static bool IsOwnerApproved(ProtocolDirection direction, ushort raw, ushort logical)',
		'\t{',
		'\t\tif (direction == ProtocolDirection.Rx)',
		'\t\t{',
		`\t\t\treturn ${approval.APPROVED_RX.map(p => `(raw == ${p.key} && logical == ${p.value})`).join(' || ')};`,
		'\t\t}',
		`\t\treturn ${approval.APPROVED_TX.map(p => `(raw == ${p.value} && logical == ${p.key})`).join(' || ')};`,
		'\t}',
		'',
	].join('\n');
	const anchor = '\t\tprivate static ProtocolMappingDescriptor Tx(';
	const reg = fs.readFileSync(regPath, 'utf8');
	assert.ok(reg.includes(anchor), 'the mirror register has no anchor to insert the predicate above');
	fs.writeFileSync(regPath, reg.split(anchor).join(`${predicate}\n${anchor}`));
	return root;
}
const armed = runValidator({ json: true }, makeMirror('armed'));
ok(armed.evidenceOf('V01').some(l => /approval state: ARMED_APPROVED/.test(l)),
	'E01 a tree armed with exactly the authorized set is read as ARMED_APPROVED by V01 — the state Increment 24 '
	+ `shipped and Increment 25 widened, described from bytes rather than from a sentence (evidence: ${armed.evidenceOf('V01').find(l => /approval state/.test(l)) || 'none'})`);
ok(armed.verdictOf('V07') === 'PASS', 'E02 V07 stays green when the live lists are exactly the authorized set');
ok(armed.verdictOf('V06') === 'PASS', 'E03 V06 stays green while the Divination row is not live');
ok(armed.verdictOf('V01') === 'FAIL',
	`E04 and V01 goes FAIL in a mirror, because a temp directory has no repository state to re-read: the row refuses `
	+ `to certify what it cannot see rather than passing on the file half alone (verdict ${armed.verdictOf('V01')})`);

const foreign = runValidator({ json: true }, makeMirror('foreign'));
ok(foreign.verdictOf('V07') === 'FAIL', 'E05 an armed tree carrying one unapproved RX pair (1004 -> 429) fails V07');
ok(foreign.evidenceOf('V07').some(l => /1004->429/.test(l)), 'E06 and V07 names the pair rather than reporting a count');
ok(foreign.evidenceOf('V01').some(l => /ARMED_OTHER/.test(l)), 'E07 with V01 describing the state as armed-but-not-authorized');
ok(foreign.status === 1, `E08 so the instrument refuses the activation (exit ${foreign.status})`);

const divination = runValidator({ json: true }, makeMirror('divination'));
ok(divination.verdictOf('V06') === 'FAIL', 'E09 an armed tree carrying the excluded 71 -> 914 fails V06');
ok(divination.evidenceOf('V06').some(l => /LIVE \(a finding\)/.test(l)), 'E10 and says so in the live/not-live line');
ok(divination.verdictOf('V07') === 'FAIL', 'E11 and fails V07 too — two rows own that fact on purpose, so deleting one predicate still cannot hide it');
// What the three mirrors did to the gates, stated rather than assumed. Before Increment 24 armed the tree
// this suite silently depended on the shipped gates being CLOSED, because that was the only state it knew;
// the day the tree armed, the mirrors would have started inheriting an open gate from the copy and the E
// rows would have been proving nothing about the gate predicate. E12 is what keeps that from recurring
// whichever polarity the tree holds next.
ok(gateMoves.length === 6 && gateMoves.every(m => /open$/.test(m) || /-> open$/.test(m)),
	`E12 every mirror ends with both gates open, and says which way it moved (${gateMoves.join('; ') || 'no mirror recorded its gates'})`);

// ---------------------------------------------------------------- F — the shipped tree did not move

const drift = GUARDED.filter(rel => !fs.existsSync(abs(rel)) || sha(rel) !== before.get(rel));
ok(drift.length === 0, `F01 all ${GUARDED.length} inputs this suite read are byte-identical afterwards (${drift.join(', ') || 'no drift'})`);
ok(mdOne.startsWith(dir) && mdTwo.startsWith(dir),
	'F02 every document this suite rendered went to its own temp directory; the committed validation artifact is the runner\'s output alone');
fs.rmSync(dir, { recursive: true, force: true });

console.log('');
console.log(`${checks - failed}/${checks} validation-instrument checks passed — tree state ${live.verdict}`);
if (failed) {
	console.log(`failing: ${problems.join(' | ')}`);
	process.exit(1);
}
