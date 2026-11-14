// Task 13 Increment 25 — the ten activation validations, run over the set the owner's live-session
// authorization expanded. The validations themselves are the mechanism introduced under sections 1-4 of
// "OWNER AUTHORIZATION — LIMITED LOBBY MAPPING / INCREMENT 24".
//
// INCREMENT 25 REUSES THIS TOOL. The owner's live-session message authorizes expanding the activated set
// as far as Character Creation -> Lobby needs, on condition that every added mapping is verified first and
// that the existing gates and safeguards stay in force. That is the same ten validations over a bigger set,
// so they run here rather than in a second tool with a second, weaker opinion: what changed is the expected
// membership in V02 and the two population labels in V03, both read from tools/approved_activation_set.js.
//
// WHY THIS EXISTS SEPARATELY. Section 2 lists ten validations and makes the activation conditional on
// all of them ("If any validation fails, DO NOT activate"). They are not ten assertions about one file:
// they span the repository state, the candidate set, a fingerprint computed by compiled C#, the
// toolchain's own guards, the resolver chain, the exclusions, a dispatch hazard and a record. A report
// that says "all ten passed" is exactly the kind of prose this campaign has been built to refuse, so
// every row below cites the machine line that decided it — a probe PASS line, a parsed initializer, a
// re-derived manifest set, a suite footer — and prints the verdict the evidence produced, including the
// one validation whose PREMISE the owner's message gets wrong.
//
// WHAT THIS TOOL NEVER DOES. It does not activate: it opens no gate, populates no approval list, grants
// no permission, writes no shipped file, compiles nothing and runs nothing that touches a socket. The
// heavy evidence is produced by tools/run_increment25_validation.sh, which hands this tool the probe
// transcripts, the suite results and the dry-run record as files. Digests are the special case: they are
// SHA-256 fingerprints computed by ActivationCandidateSet.cs, so this tool READS them out of the probe
// transcript and refuses to re-implement them in JavaScript — a JS digest would be a second authority,
// and two authorities disagreeing is the defect Increment 21 named.
//
// Usage
//   node tools/activation_validate.js [options]
//     --probe <log>          shipped-mode probe transcript (required; V3/V5/V6/V7 read it)
//     --probe-scratch <log>  scratch-mode transcript (optional; proves the carried set fingerprints the
//                            same proposal through the generator's own output)
//     --suites <json>        [{"name":..,"exit":0,"footer":..}] from the validation runner (required)
//     --record <json>        the dry-run tool's own record (optional; V4/V9 read it when present)
//     --out <md>             write the validation artifact
//     --json                 one JSON object instead of the table
// Exit status: 0 when every validation is PASS or a declared FINDING, 1 when any validation FAILS.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const approval = require(path.join(__dirname, 'approved_activation_set.js'));

const ROOT = path.resolve(__dirname, '..');
const TABLE_REL = approval.TABLE_REL;
const REGISTER_REL = approval.REGISTER_REL;
const CONF_REL = approval.CONF_REL;
const CONN_REL = 'AgentServer/AgentServer.Network.Connection/ClientConnection.cs';
const OPCODES_REL = 'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs';
const GENERATOR_REL = 'tools/gen_r187237_opcode_table.js';
// The files an activation would touch, and the ones it must not. Listed explicitly so V8 and V10 can say
// which set a reader is looking at instead of trusting a sentence.
const ACTIVATION_TARGETS = [CONF_REL, TABLE_REL, REGISTER_REL];
const NOT_TOUCHED = [CONN_REL, OPCODES_REL];
// The published dry-run artifact V3 compares its fresh digests against. Each increment publishes its own
// file and none of them is ever rewritten: Task13_Increment24_ScratchActivationDryRun.md still carries the
// four/two labels and digests that were true the day it was written, which is why the pointer moves rather
// than the historical file.
const ARTIFACT_REL = 'reports/Task12/Task13/Task13_Increment25_ScratchActivationDryRun.md';

const sha = rel => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const lineCount = rel => read(rel).replace(/\n$/, '').split('\n').length;
// The dry-run record stores a carried list as the initializer TEXT the generator wrote, not as pairs,
// so reading a pair out of it needs the same literal the generator emits.
const pairsOf = text => [...String(text == null ? '' : text).matchAll(/\(\s*(\d+)\s*,\s*(\d+)\s*\)/g)].map(m => `${m[1]}->${m[2]}`);
const git = (...args) => {
	const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
	return r.status === 0 ? r.stdout : `git ${args.join(' ')} exited ${r.status}`;
};

// ---------------------------------------------------------------- the arguments

function option(name) {
	const at = process.argv.indexOf(name);
	return at >= 0 ? process.argv[at + 1] : null;
}
const PROBE = option('--probe');
const PROBE_SCRATCH = option('--probe-scratch');
const SUITES = option('--suites');
const RECORD = option('--record');
const OUT = option('--out');
const AS_JSON = process.argv.includes('--json');

function readJsonFile(p, label) {
	if (!p) return null;
	const abs = path.resolve(ROOT, p);
	if (!fs.existsSync(abs)) throw new Error(`${label} points at a file that does not exist: ${p}`);
	return JSON.parse(fs.readFileSync(abs, 'utf8'));
}
const suites = readJsonFile(SUITES, '--suites') || [];
const record = readJsonFile(RECORD, '--record');
const probeLog = PROBE ? fs.readFileSync(path.resolve(ROOT, PROBE), 'utf8').replace(/\r\n/g, '\n') : null;
const probeScratchLog = PROBE_SCRATCH ? fs.readFileSync(path.resolve(ROOT, PROBE_SCRATCH), 'utf8').replace(/\r\n/g, '\n') : null;

// ---------------------------------------------------------------- the verdict table

const rows = [];
// evidence is what decided the row. A PASS with no evidence line is a claim, and MASTER TASK section 6
// forbids promoting a claim into a verification level.
function validate(id, title, ok, evidence, findingText) {
	rows.push({
		id,
		title,
		verdict: ok ? 'PASS' : (findingText ? 'FINDING' : 'FAIL'),
		summary: ok ? null : (findingText || evidence[0] || 'no evidence'),
		evidence: evidence.filter(l => String(l).length),
	});
	return ok;
}
// ---------------------------------------------------------------- V1 — the tree as it is now

const state = approval.readStateIn(ROOT);
const verdict = approval.classify(state);
const head = git('rev-parse', '--short', 'HEAD').trim();
const branch = git('rev-parse', '--abbrev-ref', 'HEAD').trim();
const porcelain = git('status', '--porcelain').split('\n').filter(l => l.length);
const tableSource = read(TABLE_REL);
const registerSource = read(REGISTER_REL);
const confSource = read(CONF_REL);
const rxDeclLine = tableSource.split('\n').findIndex(l => l.includes('ApprovedRxEntries = ')) + 1;
const txDeclLine = tableSource.split('\n').findIndex(l => l.includes('ApprovedTxEntries = ')) + 1;
validate('V01', 're-read the current source and repository state',
	['DORMANT', 'ARMED_APPROVED'].includes(verdict.verdict) && /^[0-9a-f]{7,}$/.test(head),
	[
		`git ${branch}@${head}; ${porcelain.length} porcelain status line(s)${porcelain.length ? ` [${porcelain.slice(0, 6).join(' | ')}]` : ''}`,
		`approval state: ${verdict.verdict} — ${verdict.summary}`,
		`${CONF_REL}: EnableRxTranslation=${state.rxGate} EnableTxTranslation=${state.txGate}`,
		`${TABLE_REL} (${lineCount(TABLE_REL)} lines): rx ${state.rxPairs.map(p => `${p.key}->${p.value}`).join(' ') || '(empty)'} at line ${rxDeclLine}; tx ${state.txPairs.map(p => `${p.key}->${p.value}`).join(' ') || '(empty)'} at line ${txDeclLine}`,
		`${REGISTER_REL}: ${lineCount(REGISTER_REL)} lines, IsOwnerApproved present=${state.permitted.present}`,
		...ACTIVATION_TARGETS.map(rel => `sha256 ${sha(rel)}  ${rel}`),
	]);

// ---------------------------------------------------------------- V2 — the exact candidate set

const audit = approval.candidateSetAudit(registerSource);
validate('V02', 'build the exact candidate set, pair by pair, out of the authorization and the register',
	audit.findings.length === 0 && approval.APPROVED_RX.length === 5 && approval.APPROVED_TX.length === 3
	&& approval.PERMITTED_DESCRIPTORS.length === 8,
	[
		`approved RX: ${approval.APPROVED_RX.map(p => `${p.key}->${p.value} (${p.name})`).join(', ')}`,
		`approved TX: ${approval.APPROVED_TX.map(p => `${p.key}->${p.value} (${p.name})`).join(', ')}`,
		`descriptors section 3 permits: ${approval.PERMITTED_DESCRIPTORS.map(d => `${d.direction} ${d.raw}->${d.logical}`).join(', ')}`,
		`where each pair came from: Increment 24 section 1 approved ${approval.APPROVED_RX.length - approval.ADDITIONS_RX.length} of the lobby-burst packet's six RX plus its two TX; the Increment 25 live-session authorization added ${[...approval.ADDITIONS_RX, ...approval.ADDITIONS_TX].map(p => `${p.key}->${p.value} (${p.from})`).join(', ')}`,
		`register audit findings: ${audit.findings.length ? audit.findings.join('; ') : 'none — every approved pair resolves to a descriptor row of the same direction'}`,
	]);

// ---------------------------------------------------------------- V3 — fresh digests

// Only the compiled candidate set can produce these. The labels are the probe's own, so a population
// that is not in the transcript is a FAIL rather than a gap a reader has to notice.
function digestBlocks(log) {
	const out = new Map();
	if (!log) return out;
	const lines = log.split('\n');
	for (let i = 0; i < lines.length; i++) {
		const m = /^MEAS D01 (\S+)/.exec(lines[i]);
		if (!m) continue;
		const block = lines.slice(i + 1, i + 6).join('\n');
		const digest = /DIGEST=([0-9a-f]{64})/.exec(block);
		const pairs = /pairs=(.*)/.exec(block);
		const scope = /scope=(.*)/.exec(block);
		const permitted = /permitted=(\d+)\/(\d+)/.exec(block);
		if (digest) out.set(m[1], {
			digest: digest[1],
			scope: scope ? scope[1].trim() : null,
			pairs: pairs ? (pairs[1].trim() || '(none — no resolver pairs in the proposal)') : null,
			permitted: permitted ? `${permitted[1]}/${permitted[2]}` : null,
		});
	}
	return out;
}
const blocks = digestBlocks(probeLog);
// The probe labels the two authorized populations without a count in them (see
// tools/tests/ScratchActivationProbe.cs Populations()): the set grows only when the owner authorizes
// another mapping, and a label naming four would make the fifth a lie. The identity of the set is its
// digest, which does move when membership moves — that is what validation 2.3 asks to see.
const AUTHORIZED_RX_LABEL = 'Task13-owner-approved-rx-set';
const AUTHORIZED_TX_LABEL = 'Task13-owner-approved-tx-set';
const authorizedRx = blocks.get(AUTHORIZED_RX_LABEL);
const authorizedTx = blocks.get(AUTHORIZED_TX_LABEL);
const rx6 = blocks.get('Task13-Increment22-owner-decision-lobby-critical-rx6');
const tx2Candidate = blocks.get('Task13-Increment22-owner-decision-lobby-critical-tx2');
const publishedArtifact = path.join(ROOT, ARTIFACT_REL);
const publishedBlocks = fs.existsSync(publishedArtifact)
	? digestBlocks(fs.readFileSync(publishedArtifact, 'utf8').replace(/\r\n/g, '\n')) : new Map();
const publishedAuthorizedRx = publishedBlocks.get(AUTHORIZED_RX_LABEL);
const publishedAuthorizedTx = publishedBlocks.get(AUTHORIZED_TX_LABEL);
const scratchBlocks = digestBlocks(probeScratchLog);
const scratchAuthorizedRx = scratchBlocks.get(AUTHORIZED_RX_LABEL);
const scratchAuthorizedTx = scratchBlocks.get(AUTHORIZED_TX_LABEL);
// A digest fingerprints the PROPOSAL (scope + provenance + every member field), and the members come from
// the register, which is the shipped file in both compiles — so the scratch run, which translates the
// generator's own carried output, has to print the same two numbers. If it does not, one of the two
// tables describes a different set than the owner approved.
const scratchAgrees = !probeScratchLog || (!!authorizedRx && !!authorizedTx && !!scratchAuthorizedRx && !!scratchAuthorizedTx
	&& scratchAuthorizedRx.digest === authorizedRx.digest && scratchAuthorizedTx.digest === authorizedTx.digest);
// Same argument across time: the committed dry-run artifact carries these labels from its own probe run,
// so a fresh run that disagrees means either the set moved or the artifact is stale and is about to be
// quoted as current. Failing here is what forces a regeneration instead of a silent drift.
const publishedAgrees = !publishedBlocks.size || !authorizedRx || !authorizedTx || !publishedAuthorizedRx
	? true : (publishedAuthorizedRx.digest === authorizedRx.digest && !!publishedAuthorizedTx && publishedAuthorizedTx.digest === authorizedTx.digest);
validate('V03', 'calculate fresh RX and TX digests, and prove they are not the inherited proposal fingerprints',
	!!PROBE && !!authorizedRx && !!authorizedTx && !!rx6 && !!tx2Candidate
	&& authorizedRx.digest !== rx6.digest && authorizedTx.digest !== tx2Candidate.digest
	&& /^[0-9a-f]{64}$/.test(authorizedRx.digest) && /^[0-9a-f]{64}$/.test(authorizedTx.digest)
	&& scratchAgrees && publishedAgrees,
	[
		PROBE ? `probe transcript: <temp>/${path.basename(PROBE)} (produced by tools/run_increment25_validation.sh step 3a)` : 'NO --probe TRANSCRIPT: a digest must come out of ActivationCandidateSet.cs, not out of this tool',
		authorizedRx && `authorized RX (${authorizedRx.pairs && authorizedRx.pairs.split(',').length} pairs) ${authorizedRx.digest}  [${authorizedRx.pairs}]  ${authorizedRx.scope}  permitted=${authorizedRx.permitted}`,
		authorizedTx && `authorized TX (${authorizedTx.pairs && authorizedTx.pairs.split(',').length} pairs) ${authorizedTx.digest}  [${authorizedTx.pairs}]  ${authorizedTx.scope}  permitted=${authorizedTx.permitted}`,
		rx6 && `inherited six-RX digest (must NOT be reused) ${rx6.digest}`,
		tx2Candidate && `inherited two-TX candidate digest (must NOT be reused) ${tx2Candidate.digest}`,
		probeScratchLog ? `scratch-mode compile (the generator's own carried output): rx ${scratchAuthorizedRx ? scratchAuthorizedRx.digest : 'MISSING'} tx ${scratchAuthorizedTx ? scratchAuthorizedTx.digest : 'MISSING'} — ${scratchAgrees ? 'identical to the shipped compile, so a digest fingerprints the proposal and not the table' : 'DIFFERENT — one of the two files is not the authorized set'}` : null,
		publishedAuthorizedRx && authorizedRx && authorizedTx ? `the same labels in ${ARTIFACT_REL}: rx ${publishedAuthorizedRx.digest === authorizedRx.digest ? 'reproduced' : 'MOVED'} tx ${publishedAuthorizedTx && publishedAuthorizedTx.digest === authorizedTx.digest ? 'reproduced' : 'MOVED'}${publishedAgrees ? '' : ' — regenerate the dry-run artifact before quoting either'}` : null,
	].filter(Boolean));

// ---------------------------------------------------------------- V4 — the suites and the scenarios

const failedSuites = suites.filter(s => s.exit !== 0).map(s => s.name);
const scenarios = record && Array.isArray(record.scenarios) ? record.scenarios : null;
const scenarioMismatch = scenarios ? scenarios.filter(s => !s.matched).map(s => s.id) : null;
validate('V04', 'run the existing dry-run scenarios and the regression / acceptance suites',
	suites.length >= 5 && failedSuites.length === 0 && (!scenarios || (scenarios.length === 12 && scenarioMismatch.length === 0)),
	[
		...suites.map(s => `${s.exit === 0 ? 'green' : 'RED'}  ${s.name}: ${s.footer || `exit ${s.exit}`}`),
		scenarios ? `dry-run record: ${scenarios.length} scenarios, ${scenarios.filter(s => s.verdict === 'carry').length} carried, ${scenarios.filter(s => s.verdict === 'refuse').length} refused, ${scenarioMismatch.length} not matching their own expectation` : null,
		scenarios && scenarioMismatch.length ? `scenarios that disagreed with the tool's model: ${scenarioMismatch.join(', ')}` : null,
	].filter(Boolean));

// ---------------------------------------------------------------- V5 / V6 — the guards, off the probe

function probeLine(pattern) {
	if (!probeLog) return null;
	const m = new RegExp(pattern).exec(probeLog);
	return m ? m[0].trim() : null;
}
const c04 = probeLine(/^PASS C04 .*$/m);
const c02 = probeLine(/^PASS C02 .*$/m);
const c03 = probeLine(/^PASS C03 .*$/m);
validate('V05', 'the TX chain guard accepts the authorized TX set',
	!!c04 && !!c02,
	[
		c04 || 'the probe never reported building the authorized TX map',
		c02 || 'the probe never reported the register TX candidate set passing the guard',
		c03 || null,
		`authorized TX pairs handed to the shipped constructor: ${approval.APPROVED_TX.map(p => `(${p.key}, ${p.value})`).join(', ')}`,
	].filter(Boolean));

const c05 = probeLine(/^PASS C05 .*$/m);
const c06 = probeLine(/^PASS C06 .*$/m);
const c07 = probeLine(/^PASS C07 .*$/m);
const divinationLive = state.txPairs.some(p => p.key === 71 && p.value === 914);
validate('V06', '71 -> 914 stays excluded, and no chain collision is introduced',
	!!c06 && !!c07 && !divinationLive,
	[
		c06 || 'the probe never reported why the Divination row cannot ride',
		c07 || 'adding the Divination row to the authorized set did not throw the real guard',
		c05 || null,
		`the shipped TX approval list is ${state.txPairs.map(p => `${p.key}->${p.value}`).join(', ') || '(empty)'}, so 71->914 is ${divinationLive ? 'LIVE (a finding)' : 'not live'}`,
	]);

// ---------------------------------------------------------------- V7 — nothing unapproved is included

const rxOutside = state.rxPairs.filter(p => !approval.APPROVED_RX.some(a => a.key === p.key && a.value === p.value));
const txOutside = state.txPairs.filter(p => !approval.APPROVED_TX.some(a => a.key === p.key && a.value === p.value));
const excludedLive = [
	...approval.EXCLUDED_RX.filter(e => e.value !== null && state.rxPairs.some(p => p.key === e.key && p.value === e.value)),
	...approval.EXCLUDED_TX.filter(e => state.txPairs.some(p => p.key === e.key && p.value === e.value)),
];
const f04 = probeLine(/^PASS F04 .*$/m);
const f05 = probeLine(/^PASS F05 .*$/m);
validate('V07', 'no unapproved mapping is included, in the shipped tree or in the set about to be activated',
	rxOutside.length === 0 && txOutside.length === 0 && excludedLive.length === 0 && !!f04 && !!f05,
	[
		`shipped RX ${state.rxPairs.map(p => `${p.key}->${p.value}`).join(', ') || '(empty)'} outside the authorized set: ${rxOutside.map(p => `${p.key}->${p.value}`).join(', ') || 'none'}`,
		`shipped TX ${state.txPairs.map(p => `${p.key}->${p.value}`).join(', ') || '(empty)'} outside the authorized set: ${txOutside.map(p => `${p.key}->${p.value}`).join(', ') || 'none'}`,
		`section 4 exclusions found live: ${excludedLive.map(e => `${e.key}->${e.value}`).join(', ') || 'none'}`,
		f04 || 'the probe did not answer F04 (the on-disk lists, not the compiled ones)',
		f05 || 'the probe did not answer F05',
	]);

// ---------------------------------------------------------------- V8 — the 363 dispatch hazard

// The authorization asks to "verify that the 363 hazardous dispatch remains gated out". Measured, not
// assumed, and it does not hold: 363 is eServer_KICK_PLAYER_REQ, ClientConnection dispatches on the
// RESOLVED LOGICAL value, and the case label is written as `case Opcodes.eServer_KICK_PLAYER_REQ:` — the
// number 363 never appears in that file, which is the exact grep trap this campaign has been bitten by
// twice, so the measurement resolves the name out of Opcodes.cs first and then looks for the label in
// both spellings. Nothing in this authorization gates it: the approval lists decide which raw numbers
// become which logical numbers, and the dispatch happens after that decision. What the activation DOES
// control is answered here too (it introduces no mapping whose logical is 363), and what stands in front
// of the handler is reported with its line number rather than characterised. The gap is a FINDING, not a
// PASS — reporting a false premise as green is the failure mode this whole campaign is built to avoid.
const opcodeSource = read(OPCODES_REL);
const kickDecl = /\b(eServer_KICK_PLAYER_REQ)\s*=\s*(\d+)/.exec(opcodeSource);
const kickName = kickDecl ? kickDecl[1] : null;
const kickValue = kickDecl ? Number(kickDecl[2]) : null;
const connSource = read(CONN_REL);
const connLines = connSource.split('\n');
const at = re => connLines.map((l, i) => (re.test(l) ? i + 1 : 0)).filter(Boolean);
const dispatchLines = at(new RegExp(`case\\s+(?:Opcodes\\.)?${kickName}\\s*:`)).concat(at(/\bcase\s+363\s*:/));
const resolveLine = at(/=\s*\w*\.Rx\.Resolve\(/)[0] || null;
const switchLine = at(/switch\s*\(\(Opcodes\)/)[0] || null;
const preLoginLine = at(/!\s*\w+\.isLogin\s*&&/)[0] || null;
// The pre-login frame filter is the only thing between a socket and this switch before login, so whether
// the kick name is one of its exceptions is the whole reachability answer for the logged-out phase.
const preLoginCondition = preLoginLine ? connLines.slice(preLoginLine - 1, preLoginLine + 1).join(' ') : '';
const preLoginWhitelistsKick = !!kickName && new RegExp(`Opcodes\\)?\\.(?:\\(ushort\\))?${kickName}\\b`).test(preLoginCondition);
// Manifest rows are Entry(name, raw, logical); a row whose LOGICAL is 363 is a raw number that would
// become the kick request if it were ever approved, so its approval status is the controllable half.
const entries363 = [...tableSource.matchAll(/new Entry\(\s*"([^"]*)"\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g)]
	.filter(m => Number(m[3]) === 363 || Number(m[2]) === 363)
	.map(m => `${m[1]}: raw ${m[2]} -> logical ${m[3]}`);
const has363AsApproved = approval.APPROVED_RX.some(p => p.key === 363 || p.value === 363)
	|| approval.APPROVED_TX.some(p => p.key === 363 || p.value === 363)
	|| approval.PERMITTED_DESCRIPTORS.some(d => d.raw === 363 || d.logical === 363);
const v8Controllable = !has363AsApproved && !state.rxPairs.some(p => p.key === 363 || p.value === 363)
	&& !state.txPairs.some(p => p.key === 363 || p.value === 363);
const v8Premise = dispatchLines.length === 0 || preLoginWhitelistsKick;
validate('V08', 'the 363 hazardous dispatch: what this activation controls, and what the wording assumes',
	v8Controllable && v8Premise,
	[
		`363 is not an approved pair, not a permitted descriptor and in neither shipped approval list, so this activation neither adds nor enables it: ${v8Controllable ? 'confirmed' : 'NOT confirmed'}`,
		`${OPCODES_REL}: ${kickName ? `${kickName} = ${kickValue}` : 'the name is NOT declared, so this measurement has no basis'}`,
		`${CONN_REL}: dispatch basis is the resolved value — \`Profile.Rx.Resolve\` at line ${resolveLine || '?'}, \`switch ((Opcodes)…)\` at line ${switchLine || '?'}`,
		`${CONN_REL}: ${kickName} case label at line(s) ${dispatchLines.join(', ') || 'NONE'} — ${dispatchLines.length ? 'unconditional, no gate of its own' : 'not dispatched'}`,
		`${CONN_REL}: pre-login frame filter at line ${preLoginLine || '?'} ${preLoginWhitelistsKick ? 'EXCEPTIONS the kick opcode' : 'does not exception the kick opcode, so a logged-out connection is dropped before the switch'}`,
		`${TABLE_REL}: manifest rows touching 363 — ${entries363.join('; ') || 'none'}`,
		'REACHABILITY, stated at the level the evidence supports: before login the frame filter drops it; after login the switch runs it. No approved pair claims raw 363, so a socket that sends 363 keeps the number it arrived with and the switch dispatches it to Handle_KickPlayer — today, and after this activation, exactly the same.',
		'FINDING — validation 2.8 as worded ("remains gated out") cannot be satisfied, because the property it asks to preserve is one the source never had. The approval lists gate translation, and translation happens before the dispatch; they cannot gate a case label. Closing 363 would mean editing dispatch code, which section 3 does not require and section 4 does not approve. This activation does not widen the hazard: that half is measured in the first line above. Reported for the owner to rule on, not fixed silently, and not counted as green.',
	],
	v8Controllable ? 'validation 2.8 is not satisfiable as worded: 363 is dispatched post-login and was never gated by anything this authorization controls. See the evidence lines.' : 'the activation would itself touch the 363 dispatch');

// ---------------------------------------------------------------- V9 — the NOTE stays narrow

const manifestKeys = new Set([...tableSource.matchAll(/new Entry\(\s*"[^"]*"\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g)]
	.map(m => `${m[1]}->${m[2]}`));
const noteP = approval.APPROVED_RX.filter(p => !manifestKeys.has(`${p.key}->${p.value}`));
const s9 = scenarios && scenarios.find(s => s.id === 'S9');
const s10 = scenarios && scenarios.find(s => s.id === 'S10');
// The NOTE branch has to be a warning path (notes.push) and never a membership path — the generator may
// print a NOTE about a pair, it may not put a pair into a list because it printed one. Both halves are
// measured against the shipped source rather than asserted here.
const generatorSource = read(GENERATOR_REL);
const generatorNotePath = /notes\.push/.test(generatorSource);
const generatorNoteMembers = /Approved(?:Rx|Tx)Entries[\s\S]{0,200}NOTE|NOTE[\s\S]{0,80}\.Add\(/.test(generatorSource);
validate('V09', 'the permanent generator NOTE for 858 -> 653 does not silently widen the approved set',
	noteP.length === 1 && noteP[0].key === approval.NOTE_PAIR_RX.key && noteP[0].value === approval.NOTE_PAIR_RX.value
	&& generatorNotePath && !generatorNoteMembers && (!scenarios || (s9 && s9.verdict === 'carry' && s9.owner_approval_match === true
		&& s9.note_count === 1 && s10 && s10.verdict === 'carry')),
	[
		`re-derived from the shipped table: ${approval.APPROVED_RX.length} approved RX pairs, ${manifestKeys.size} manifest rows, absent rows: ${noteP.map(p => `${p.key}->${p.value}`).join(', ') || 'none'}`,
		`NOTE_PAIR_RX = ${approval.NOTE_PAIR_RX.key}->${approval.NOTE_PAIR_RX.value}; ${GENERATOR_REL}: warning path present=${generatorNotePath}, NOTE reaches an approval list=${generatorNoteMembers ? 'YES (a finding)' : 'no'}`,
		s9 ? `S9 (seed = the authorized set) carried with ${s9.note_count} NOTE and owner_approval_match=${s9.owner_approval_match}: the generator wrote RX ${pairsOf(s9.carried_rx).join(' ') || '(empty)'} TX ${pairsOf(s9.carried_tx).join(' ') || '(empty)'}` : null,
		s10 ? `S10 (authorized set + the section 4 exclusion 1004->429) ${s10.verdict === 'carry' ? 'carried' : 'refused'} with ${s10.note_count} NOTE — this is the finding: the toolchain CARRIES a widening, so the NOTE is not the guard` : null,
		'the guard is membership, not warning: V07 of this validator compares the shipped lists against the authorized set, C04 of the dry-run suite does the same for a carried scratch table, F04/F05 of the probe read the bytes off the disk and the carryover suite proves regeneration cannot add a pair. A NOTE is information.',
	].filter(Boolean));

// ---------------------------------------------------------------- V10 — the record itself

// V10 is a check on this record, so it can only be evaluated over the rows that exist when it runs: the
// nine above it. Saying "9 + this row" is honest; reading rows.length inside the argument list would
// count 9 and print it as if it were the total.
const priorRows = rows.slice();
const blockers = priorRows.filter(r => r.verdict !== 'PASS').map(r => `${r.id} ${r.verdict}: ${r.summary}`);
validate('V10', 'record the exact candidate files, digests, test results and source state',
	priorRows.length === 9 && priorRows.every(r => r.evidence.length > 0) && suites.length >= 5 && !!authorizedRx && !!authorizedTx,
	[
		`${priorRows.length} validations evidenced before this one, every one carrying at least one machine-produced line (minimum ${Math.min(...priorRows.map(r => r.evidence.length))} lines, total ${priorRows.reduce((n, r) => n + r.evidence.length, 0)})`,
		`files this activation edits: ${ACTIVATION_TARGETS.join(', ')}`,
		`files it must not edit (run_increment25_validation.sh step 5 re-hashes all of them after this table is written): ${NOT_TOUCHED.map(rel => `${rel} (${rel === CONN_REL && dispatchLines.length ? `carries the ${kickName} case at line ${dispatchLines.join('/')}` : 'read-only here'})`).join(', ')}`,
		`digests recorded: authorized-rx ${authorizedRx ? authorizedRx.digest : 'MISSING'} authorized-tx ${authorizedTx ? authorizedTx.digest : 'MISSING'}`,
		`suites recorded: ${suites.length}`,
		`open findings: ${blockers.length ? blockers.join(' | ') : 'none'}`,
	]);

// ---------------------------------------------------------------- output

const failing = rows.filter(r => r.verdict === 'FAIL');
const findings = rows.filter(r => r.verdict === 'FINDING');
const payload = {
	verdict: failing.length ? 'DO-NOT-ACTIVATE' : (findings.length ? 'ACTIVABLE-WITH-FINDINGS' : 'ACTIVABLE'),
	head, branch, porcelainCount: porcelain.length,
	treeState: verdict.verdict, treeSummary: verdict.summary,
	gates: { rx: state.rxGate, tx: state.txGate },
	rxList: state.rxPairs.map(p => `${p.key}->${p.value}`),
	txList: state.txPairs.map(p => `${p.key}->${p.value}`),
	permittedPresent: state.permitted.present,
	authorized: {
		rx: approval.APPROVED_RX.map(p => `${p.key}->${p.value}`),
		tx: approval.APPROVED_TX.map(p => `${p.key}->${p.value}`),
		descriptors: approval.PERMITTED_DESCRIPTORS.map(d => `${d.direction} ${d.raw}->${d.logical}`),
		excludedRx: approval.EXCLUDED_RX.map(e => `${e.key}->${e.value}`),
		excludedTx: approval.EXCLUDED_TX.map(e => `${e.key}->${e.value}`),
	},
	digests: { authorizedRx: authorizedRx || null, authorizedTx: authorizedTx || null, rx6Inherited: rx6 ? rx6.digest : null, tx2Inherited: tx2Candidate ? tx2Candidate.digest : null },
	hashes: Object.fromEntries(ACTIVATION_TARGETS.concat(NOT_TOUCHED).map(rel => [rel, sha(rel)])),
	suites, validations: rows,
};
if (AS_JSON) {
	console.log(JSON.stringify(payload, null, '\t'));
} else {
	console.log(`Task 13 Increment 25 — the ten activation validations`);
	console.log(`tree ${branch}@${head} — ${verdict.verdict} (${verdict.summary}) — ${porcelain.length} status line(s)`);
	if (authorizedRx && authorizedTx) console.log(`fresh digests: authorized-rx=${authorizedRx.digest} (${authorizedRx.permitted}) authorized-tx=${authorizedTx.digest} (${authorizedTx.permitted})`);
	console.log('');
	for (const r of rows) {
		console.log(`${r.id} ${r.verdict.padEnd(7)} ${r.title}`);
		for (const line of r.evidence) console.log(`       ${line}`);
	}
	console.log('');
	console.log(`OVERALL: ${payload.verdict} (${rows.filter(r => r.verdict === 'PASS').length} PASS, ${findings.length} FINDING, ${failing.length} FAIL of ${rows.length})`);
	if (findings.length) {
		console.log('FINDINGS — things the owner should read before deciding:');
		for (const r of findings) console.log(`  ${r.id}: ${r.summary}`);
	}
	if (failing.length) {
		console.log('FAILURES — the activation conditions say DO NOT ACTIVATE:');
		for (const r of failing) console.log(`  ${r.id}: ${r.summary}`);
	}
}
if (OUT) {
	const md = [];
	md.push('# Task 13 Increment 25 — the ten activation validations');
	md.push('');
	md.push(`Generated by \`tools/activation_validate.js\` inside \`tools/run_increment25_validation.sh\`; the`);
	md.push('runner owns the steps that produce the evidence this table cites. Machine output only — every');
	md.push('evidence line below is a line a tool printed, not a sentence added afterwards.');
	md.push('');
	md.push(`- Tree: \`${branch}@${head}\`, ${porcelain.length} \`git status --porcelain\` line(s)`);
	md.push(`- Authorization state read from the shipped bytes: **${verdict.verdict}** — ${verdict.summary}`);
	md.push(`- Overall verdict: **${payload.verdict}** (${rows.filter(r => r.verdict === 'PASS').length} PASS, ${findings.length} FINDING, ${failing.length} FAIL)`);
	md.push('');
	md.push('| id | owner validation | verdict |');
	md.push('|---|---|---|');
	for (const r of rows) md.push(`| ${r.id} | ${r.title} | ${r.verdict} |`);
	md.push('');
	md.push('## Evidence, by validation');
	for (const r of rows) {
		md.push('');
		md.push(`### ${r.id} ${r.verdict} — ${r.title}`);
		md.push('');
		md.push('```text');
		for (const line of r.evidence) md.push(line);
		md.push('```');
	}
	if (findings.length) {
		md.push('');
		md.push('## Findings the owner has to rule on');
		for (const r of findings) md.push(`- **${r.id}** — ${r.summary}`);
	}
	if (failing.length) {
		md.push('');
		md.push('## Failures — the authorization forbids activation while any of these stands');
		for (const r of failing) md.push(`- **${r.id}** — ${r.summary}`);
	}
	md.push('');
	md.push('## Files and digests this record covers');
	md.push('');
	md.push('| file | sha256 | role |');
	md.push('|---|---|---|');
	for (const rel of ACTIVATION_TARGETS.concat(NOT_TOUCHED)) {
		md.push(`| \`${rel}\` | \`${sha(rel)}\` | ${ACTIVATION_TARGETS.includes(rel) ? 'the activation edits this' : 'must not change; cited because V8 reads it'} |`);
	}
	md.push('');
	md.push(`- Authorized RX digest \`${authorizedRx ? authorizedRx.digest : 'missing'}\` with \`${authorizedRx ? authorizedRx.permitted : '?'}\``);
	md.push(`- Authorized TX digest \`${authorizedTx ? authorizedTx.digest : 'missing'}\` with \`${authorizedTx ? authorizedTx.permitted : '?'}\``);
	fs.writeFileSync(path.resolve(ROOT, OUT), md.join('\n') + '\n');
}
process.exitCode = failing.length ? 1 : 0;
