// Task 13 Increments 24-25 — the offline view of the owner's activation authorizations.
//
// Owner message "OWNER AUTHORIZATION — LIMITED LOBBY MAPPING / INCREMENT 24", section 1, dated
// 2026-11-12, approves exactly four RX mappings and exactly two TX mappings, opens both translation
// gates, and grants descriptor activation permission only to those six. Sections 2 and 3 make the
// activation conditional on validating that set first; section 4 excludes every other mapping by name.
//
// Owner message "Task 13 — Live Session Investigation & Controlled Activation Expansion", dated
// 2026-11-13, extends that set: "The owner authorizes expanding the currently activated opcode set as
// necessary to make Character Creation → Lobby work", with the limits that it is not authorization for
// the whole table, not for Room/Gameplay, and that each added mapping must be verified against the
// R187237 opcode source AND the captured packet evidence before it goes in. The one pair the live
// capture actually shows (raw 1456 observed at protocol_dump.tsv:68, C->S, 5 bytes) and the response
// serializer its handler calls (logical 1071, whose R187237 wire is 1544) are added here; nothing else.
//
// Until this increment the campaign's instruments proved one invariant: the shipped tree is DORMANT
// (both gates false, both approval lists empty, no descriptor permitted). That invariant is now false
// by the owner's decision, and the honest replacement is not "delete the guards" — it is "guard the
// new, narrower truth": the tree is armed with EXACTLY this set and nothing else. Every instrument
// that used to assert dormancy reads the verdict from here, so the approved membership cannot drift
// across twenty files.
//
// This module is a READER, not an authority: the shipped C# is the authority, and what is published
// below is the owner's decision copied from the authorization text, with the numbers each row was
// taken from. It parses source text only. It never writes a file and never executes anything.
//
//   node tools/approved_activation_set.js          print the shipped activation state and the verdict
//   node tools/approved_activation_set.js --json   the same state as one JSON object
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

const CONF_REL = 'AgentServer/AgentServer/Conf.cs';
const TABLE_REL = 'AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs';
const REGISTER_REL = 'AgentServer/AgentServer.Structuring.Opcode/LoginPathRegister.cs';

// ---------------------------------------------------------------- the authorization

// Section 1, "RX approved entries (4)", plus the one RX pair the Increment-25 live capture shows.
// Ordered by raw wire so the shipped initializer, this array and the register agree on one canonical
// order.
const APPROVED_RX = [
	{ key: 217, value: 716, name: 'eServer_GET_SERVER_TIME_REQ', inManifest: true },
	{ key: 858, value: 653, name: 'eServer_GAME_OPTION_GET_REQ=>eServer_GetGameOption', inManifest: false },
	{ key: 1456, value: 345, name: 'eServer_SELECT_START_CHARACTER_REQ', inManifest: true },
	{ key: 1761, value: 1129, name: 'eServer_LIVE_MSG', inManifest: true },
	{ key: 1800, value: 1203, name: 'eServer_GET_AVATAR_REQ', inManifest: true },
];
// Section 1, "TX approved entries (2)", plus the response of the pair above. Key = the logical opcode
// the emitter writes, value = the wire.
const APPROVED_TX = [
	{ key: 815, value: 377, name: 'eServer_GAME_OPTION_GET_ACK', inManifest: true },
	{ key: 1071, value: 1544, name: 'eServer_SELECT_START_CHARACTER_ACK', inManifest: true },
	{ key: 1555, value: 71, name: 'eServer_GET_AVATAR_ACK', inManifest: true },
];
// Section 4, named exclusions. Recorded here so "no unapproved mapping is included" is a set
// comparison rather than a hope: an excluded pair that shows up in the shipped lists is a finding.
const EXCLUDED_RX = [
	{ key: 1004, value: 429, name: 'eServer_GAME_OPTION_SET_REQ (section 4: unapproved)' },
	{ key: 780, value: 1764, name: 'eServer_LOG_OUT_REQ (section 4: unapproved)' },
	{ key: 111, value: 720, name: 'SHOP_REQUEST_CHECK_CASH_REQ (section 4: unapproved)' },
	{ key: 363, value: null, name: 'the 363 hazardous dispatch (section 4: must stay out of scope)' },
];
const EXCLUDED_TX = [
	{ key: 71, value: 914, name: 'eServer_Divination_CHECK_FREE_ASK (section 1 chain collision)' },
	{ key: 1746, value: 815, name: 'DISCONNECT_FROM_SERVER_ACK (a third TX candidate, never approved)' },
];
// Section 3: both gates go true. Section 1's accepted cost: the NOTE the generator prints for this
// one pair, which must stay narrowly scoped to it.
const GATES = { rx: true, tx: true };
const NOTE_PAIR_RX = { key: 858, value: 653 };

// The pairs the Increment 22 lobby-burst packet did NOT propose, listed separately so an instrument can
// answer "where did this member come from?" without re-deriving it from a capture. Increment 24's section
// 1 approved four of that packet's six RX rows; the two pairs below entered the set under the later
// live-session authorization, and the `from` field is the evidence line that justified each one. An
// authorized pair that is neither in the proposal nor in these two is a widening nobody named.
const ADDITIONS_RX = [
	{ key: 1456, value: 345, name: 'eServer_SELECT_START_CHARACTER_REQ', from: 'protocol_dump.tsv:68, C->S, len 5' },
];
const ADDITIONS_TX = [
	{ key: 1071, value: 1544, name: 'eServer_SELECT_START_CHARACTER_ACK', from: 'no S->C capture; the serializer FirstLoginHandle calls (SourceVerified)' },
];

// The descriptors the two authorizations permit, in the register's own (direction, raw, logical) shape.
const PERMITTED_DESCRIPTORS = APPROVED_RX
	.map(p => ({ direction: 'Rx', raw: p.key, logical: p.value, name: p.name }))
	.concat(APPROVED_TX.map(p => ({ direction: 'Tx', raw: p.value, logical: p.key, name: p.name })));

const EMPTY_INITIALIZER = 'new List<KeyValuePair<ushort, ushort>>().AsReadOnly()';

// The canonical one-line initializer shape. It is the shape tools/scratch_activation_dryrun.js seeds
// and the shape tools/gen_r187237_opcode_table.js carries over verbatim, so an activation written any
// other way would make the shipped file differ from its own generator's output.
function initializerFor(pairs) {
	if (!pairs.length) return EMPTY_INITIALIZER;
	const body = pairs.map(p => `new KeyValuePair<ushort, ushort>(${p.key}, ${p.value})`).join(', ');
	return `new List<KeyValuePair<ushort, ushort>> { ${body} }.AsReadOnly()`;
}

const DECLARATION = 'public static readonly IReadOnlyList<KeyValuePair<ushort, ushort>>';

// ---------------------------------------------------------------- the shipped state

// Same line rule the shipped generator uses: the approval-list initializer never contains a ";", so
// the first line that ends in ";" is the declaration's own terminator. Reading across it would report
// the neighbouring list's approvals as this list's contents.
function parseList(source, listName) {
	const marker = `${DECLARATION} ${listName} = `;
	const at = source.indexOf(marker);
	if (at < 0) throw new Error(`readState: no "${marker}" declaration in ${path.relative(ROOT, TABLE_REL)}`);
	const valueAt = at + marker.length;
	let semiAt = -1;
	for (let cursor = valueAt; cursor < source.length;) {
		const nl = source.indexOf('\n', cursor);
		const lineText = nl < 0 ? source.slice(cursor) : source.slice(cursor, nl);
		const trimmed = lineText.replace(/\s+$/, '');
		if (trimmed.endsWith(';')) { semiAt = cursor + trimmed.length - 1; break; }
		if (nl < 0) break;
		cursor = nl + 1;
	}
	if (semiAt < 0) throw new Error(`readState: the ${listName} declaration is never terminated`);
	const initializer = source.slice(valueAt, semiAt);
	const pairs = [];
	for (const m of initializer.matchAll(/new\s+KeyValuePair<\s*ushort\s*,\s*ushort\s*>\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)/g)) {
		pairs.push({ key: Number(m[1]), value: Number(m[2]) });
	}
	const literals = (initializer.match(/new\s+KeyValuePair<\s*ushort\s*,\s*ushort\s*>\s*\(/g) || []).length;
	if (pairs.length !== literals) {
		throw new Error(`readState: ${literals} literals in ${listName} but only ${pairs.length} parsed to two decimal operands`);
	}
	return { initializer, pairs };
}

function parseGate(source, gateName) {
	const m = new RegExp(`public static bool ${gateName} = (true|false);`).exec(source);
	if (!m) throw new Error(`readState: no "public static bool ${gateName} = true|false;" declaration in ${CONF_REL}`);
	return m[1] === 'true';
}

// The register grants permission through one predicate, so the shipped permission set is readable
// without executing it: each approved tuple is written literally inside IsOwnerApproved. The RX
// branch is the brace-matched block that follows the Rx comparison; everything after it is TX.
function parsePermitted(source) {
	const at = source.indexOf('private static bool IsOwnerApproved(');
	if (at < 0) {
		return { present: false, rx: [], tx: [], text: '' };
	}
	const bodyStart = source.indexOf('{', at);
	let depth = 0, end = -1;
	for (let i = bodyStart; i < source.length; i++) {
		if (source[i] === '{') depth++;
		else if (source[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
	}
	if (end < 0) throw new Error('readState: IsOwnerApproved is never closed');
	const body = source.slice(bodyStart, end);
	const rxTest = body.indexOf('ProtocolDirection.Rx');
	if (rxTest < 0) throw new Error('readState: IsOwnerApproved has no ProtocolDirection.Rx branch, so the two directions are not separable');
	const rxBlockStart = body.indexOf('{', rxTest);
	if (rxBlockStart < 0) throw new Error('readState: the ProtocolDirection.Rx branch of IsOwnerApproved has no block');
	let rxDepth = 0, rxBlockEnd = -1;
	for (let i = rxBlockStart; i < body.length; i++) {
		if (body[i] === '{') rxDepth++;
		else if (body[i] === '}') { rxDepth--; if (rxDepth === 0) { rxBlockEnd = i; break; } }
	}
	if (rxBlockEnd < 0) throw new Error('readState: the ProtocolDirection.Rx branch of IsOwnerApproved is never closed');
	const tuples = t => [...t.matchAll(/raw\s*==\s*(\d+)\s*&&\s*logical\s*==\s*(\d+)/g)].map(m => ({ raw: Number(m[1]), logical: Number(m[2]) }));
	return { present: true, rx: tuples(body.slice(rxBlockStart, rxBlockEnd)), tx: tuples(body.slice(rxBlockEnd + 1)), text: body };
}

function readStateIn(root) {
	const conf = fs.readFileSync(path.resolve(root, CONF_REL), 'utf8');
	const table = fs.readFileSync(path.resolve(root, TABLE_REL), 'utf8');
	const register = fs.readFileSync(path.resolve(root, REGISTER_REL), 'utf8');
	const rx = parseList(table, 'ApprovedRxEntries');
	const tx = parseList(table, 'ApprovedTxEntries');
	return {
		rxGate: parseGate(conf, 'EnableRxTranslation'),
		txGate: parseGate(conf, 'EnableTxTranslation'),
		rxInitializer: rx.initializer,
		txInitializer: tx.initializer,
		rxPairs: rx.pairs,
		txPairs: tx.pairs,
		permitted: parsePermitted(register),
	};
}

// ---------------------------------------------------------------- the verdict

// The register rows the authorization can name. An approved pair with no descriptor row of the same
// direction means the authorization refers to a mapping this campaign never registered, and a
// permitted tuple that names no row grants permission to nothing.
function descriptorRows(registerSource) {
	const rows = [];
	for (const m of registerSource.matchAll(/^(\t+)(Rx|Tx)\((\d+),\s*(\d+),\s*"([^"]*)"/gm)) {
		rows.push({ direction: m[2], raw: Number(m[3]), logical: Number(m[4]), name: m[5], indent: m[1].length });
	}
	return rows;
}

function candidateSetAudit(registerSource) {
	const findings = [];
	const rows = descriptorRows(registerSource);
	const has = (direction, raw, logical) => rows.some(r => r.direction === direction && r.raw === raw && r.logical === logical);
	for (const p of APPROVED_RX) if (!has('Rx', p.key, p.value)) findings.push(`approved RX ${p.key}->${p.value} has no Rx descriptor row in the register`);
	for (const p of APPROVED_TX) if (!has('Tx', p.value, p.key)) findings.push(`approved TX ${p.key}->${p.value} has no Tx descriptor row in the register (register order is raw,logical = ${p.value},${p.key})`);
	for (const d of PERMITTED_DESCRIPTORS) if (!has(d.direction, d.raw, d.logical)) findings.push(`permitted ${d.direction} ${d.raw}->${d.logical} has no descriptor row`);
	return { rows, findings };
}

function sameSet(actual, approved) {
	const a = actual.map(p => `${p.key}->${p.value}`).sort();
	const b = approved.map(p => `${p.key}->${p.value}`).sort();
	return a.length === b.length && a.every((v, i) => v === b[i]);
}

// ARMED_APPROVED is the only armed state this campaign will describe. DORMANT stays legal: every
// instrument still has to work in a tree that has not been activated yet (mirrors, controls, the
// frozen Increment 22/23 artifacts). ARMED_OTHER is a finding, never a warning — an approval list
// that differs from the owner's set means somebody widened or narrowed it without an authorization.
// The findings list is a DIFF against the authorized end state, so a dormant tree reports four of
// them (two gates, two lists); that is the pre-activation baseline, not a refusal. Only a tree that
// is armed and still carries findings is ARMED_OTHER.
function classify(state) {
	const findings = [];
	const dormant = !state.rxGate && !state.txGate && !state.rxPairs.length && !state.txPairs.length
		&& !state.permitted.rx.length && !state.permitted.tx.length;
	if (state.rxGate !== GATES.rx) findings.push(`EnableRxTranslation=${state.rxGate}, the authorization says ${GATES.rx}`);
	if (state.txGate !== GATES.tx) findings.push(`EnableTxTranslation=${state.txGate}, the authorization says ${GATES.tx}`);
	if (!sameSet(state.rxPairs, APPROVED_RX)) {
		findings.push(`ApprovedRxEntries is ${state.rxPairs.map(p => `${p.key}->${p.value}`).join(', ') || '(empty)'}, the authorization is ${APPROVED_RX.map(p => `${p.key}->${p.value}`).join(', ')}`);
	}
	if (!sameSet(state.txPairs, APPROVED_TX)) {
		findings.push(`ApprovedTxEntries is ${state.txPairs.map(p => `${p.key}->${p.value}`).join(', ') || '(empty)'}, the authorization is ${APPROVED_TX.map(p => `${p.key}->${p.value}`).join(', ')}`);
	}
	for (const ex of EXCLUDED_RX) {
		if (ex.value !== null && state.rxPairs.some(p => p.key === ex.key && p.value === ex.value)) findings.push(`excluded RX ${ex.key}->${ex.value} (${ex.name}) is in the shipped list`);
	}
	for (const ex of EXCLUDED_TX) {
		if (state.txPairs.some(p => p.key === ex.key && p.value === ex.value)) findings.push(`excluded TX ${ex.key}->${ex.value} (${ex.name}) is in the shipped list`);
	}
	if (!state.permitted.present && !dormant) findings.push('the register grants permission some other way than IsOwnerApproved');
	return {
		verdict: dormant ? 'DORMANT' : (findings.length ? 'ARMED_OTHER' : 'ARMED_APPROVED'),
		findings,
		summary: dormant ? 'dormant: both gates false, both lists empty, no descriptor permitted'
			: `armed rx=${state.rxPairs.length} tx=${state.txPairs.length} gates=${state.rxGate ? 'on' : 'off'}/${state.txGate ? 'on' : 'off'} permitted=${state.permitted.rx.length + state.permitted.tx.length}`,
	};
}

// One line for an instrument header, so a reader of any artifact can tell which tree produced it.
function describe(state) {
	return `${classify(state).verdict} (${classify(state).summary})`;
}

// One line of command-line flags carrying the whole authorization, for the compiled probes that used
// to assert dormancy and now have to assert "armed with exactly this set and nothing else". Passing it
// in rather than copying it is the point: a probe that hard-codes 217->716 in twelve files drifts the
// moment this module changes, and the drift would be silent because the probe would still be green.
// An excluded RX with no logical side (363) is printed as the bare raw, meaning "must not translate".
function flagsFor() {
	const pair = p => `${p.key}:${p.value}`;
	const excluded = p => (p.value === null ? `${p.key}` : `${p.key}:${p.value}`);
	return [
		`--approved-rx=${APPROVED_RX.map(pair).join(',')}`,
		`--approved-tx=${APPROVED_TX.map(pair).join(',')}`,
		`--excluded-rx=${EXCLUDED_RX.map(excluded).join(',')}`,
		`--excluded-tx=${EXCLUDED_TX.map(pair).join(',')}`,
		`--gates=rx=${GATES.rx},tx=${GATES.tx}`,
		`--permitted=${PERMITTED_DESCRIPTORS.map(d => `${d.direction}:${d.raw}:${d.logical}`).join(',')}`,
		// The two additions carried separately so a compiled instrument can pin a register population
		// as "the size the proposal had, plus exactly the pairs this increment named" instead of a
		// typed number that goes stale the moment the set moves. An empty list prints as an empty value.
		`--additions-rx=${ADDITIONS_RX.map(pair).join(',')}`,
		`--additions-tx=${ADDITIONS_TX.map(pair).join(',')}`,
	].join(' ');
}

function main(argv) {
	const asJson = argv.includes('--json');
	if (argv.includes('--flags')) { console.log(flagsFor()); return; }
	const state = readStateIn(ROOT);
	const verdict = classify(state);
	if (asJson) { console.log(JSON.stringify({ state, verdict }, null, '\t')); }
	else {
		console.log(`approved_activation_set: ${verdict.verdict} — ${verdict.summary}`);
		console.log(`  gates          rx=${state.rxGate} tx=${state.txGate} (authorization: rx=${GATES.rx} tx=${GATES.tx})`);
		console.log(`  ApprovedRxEntries  ${state.rxPairs.length ? state.rxPairs.map(p => `${p.key}->${p.value}`).join(' ') : '(empty)'}   authorized: ${APPROVED_RX.map(p => `${p.key}->${p.value}`).join(' ')}`);
		console.log(`  ApprovedTxEntries  ${state.txPairs.length ? state.txPairs.map(p => `${p.key}->${p.value}`).join(' ') : '(empty)'}   authorized: ${APPROVED_TX.map(p => `${p.key}->${p.value}`).join(' ')}`);
		console.log(`  permitted        ${state.permitted.present ? `Rx ${state.permitted.rx.length} / Tx ${state.permitted.tx.length}` : 'no IsOwnerApproved predicate in the register'}   authorized: Rx ${APPROVED_RX.length} / Tx ${APPROVED_TX.length}`);
		for (const f of verdict.findings) console.log('  FINDING ' + f);
	}
	if (verdict.verdict === 'ARMED_OTHER') process.exitCode = 1;
}

module.exports = {
	ROOT, CONF_REL, TABLE_REL, REGISTER_REL, DECLARATION, EMPTY_INITIALIZER,
	APPROVED_RX, APPROVED_TX, EXCLUDED_RX, EXCLUDED_TX, GATES, NOTE_PAIR_RX, PERMITTED_DESCRIPTORS,
	ADDITIONS_RX, ADDITIONS_TX,
	initializerFor, parseList, parseGate, parsePermitted, descriptorRows, candidateSetAudit,
	readStateIn, classify, describe, sameSet, flagsFor,
};

if (require.main === module) main(process.argv.slice(2));
