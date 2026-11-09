// Task 12 Increment 8 — Part C: offline evidence-promotion review.
//
// For every claimed opcode mapping this reports how far the evidence actually reaches, and why.
// Two axes are kept apart on purpose, because collapsing them is exactly how a complete packet
// gets mistaken for a confirmed mapping:
//
//   NUMERIC observation confidence — "was this wire number seen on the wire, with what body?"
//       (Part B output: UNKNOWN / NAME_MATCHED / SOURCE_VERIFIED / CAPTURE_CONFIRMED / CONFLICT)
//   SEMANTIC mapping confidence   — "is the Wire -> Logical pairing itself established?"
//       A capture taken while translation is disabled resolves every RX row to itself, so it can
//       prove the number arrived but can never prove the pairing, however complete the body is.
//
// Sources of semantic evidence, strongest first:
//   1. CAPTURE_CONFIRMED — a capture row that states mapping_applied=true and shows this exact
//      raw -> logical pair, with at least one provably complete body.
//   2. SOURCE_VERIFIED  — the server source demonstrably routes (RX dispatch case) or emits
//      (TX WriteOP) the claimed logical name. Proves the server side of the pair only.
//   3. NAME_MATCHED     — the CSV name table and/or the manifest agree on the name. Alone, this
//      is never promotable, no matter how many name sources agree.
//   4. CONFLICT         — a numeric or semantic contradiction. A finding, not a rank.
//
// This tool is read-only over every input and writes only under the evidence directory. It never
// touches R187237OpcodeTable.cs, ApprovedRxEntries/ApprovedTxEntries, Conf gates, or any .cs file.
//
// Usage: node tools/promotion_review.js [--evidence reports/Task12/evidence]
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
// Increment 9C (DG-01 requirement 4): the namespace facts live in the C# registry declaration and are
// read from there, so this tool and the admission catalog cannot disagree about what a scope is.
const registry = require('./namespace_registry.js');

function arg(name, dflt) {
	const i = process.argv.indexOf('--' + name);
	return i >= 0 && process.argv[i + 1] !== undefined ? process.argv[i + 1] : dflt;
}

const EVIDENCE = path.resolve(ROOT, arg('evidence', path.join('reports', 'Task12', 'evidence')));
const OPDIR = path.join('AgentServer', 'AgentServer.Structuring.Opcode');
const MANIFEST_CS = path.join(OPDIR, 'R187237OpcodeTable.cs');
const OPCODES_CS = path.join(OPDIR, 'Opcodes.cs');
const REGISTER_CS = path.join(OPDIR, 'LoginPathRegister.cs');
const NAME_TABLE = path.join('tools', 'trgame_client_opcodes.tsv');
const DISPATCH_CS = path.join('AgentServer', 'AgentServer.Network.Connection', 'ClientConnection.cs');
const PACKET_DIR = path.join('AgentServer', 'AgentServer.Packet.Send');

const OUTER_NS = registry.requireOuter();
const PROCESS = OUTER_NS.owner;
const NAMESPACE = OUTER_NS.aliases[0];
const NUMERIC = { UNKNOWN: 0, NAME_MATCHED: 1, SOURCE_VERIFIED: 2, CAPTURE_CONFIRMED: 3, CONFLICT: 4 };
// Room-surface names found in the client CSV. They live in a different namespace, so a CSV row that
// reads eRoom_* says nothing about what the outer protocol sends on that wire number.
// 9C: this rule now comes from tools/namespace_registry.js, the one place it is written down; the
// scope strings above come from the same registry row the admission catalog resolves. It is kept as
// a name-shape rule because registry membership classification would move 18 corpus names and could
// not decide 1448 more - see the 9C report, section "INNER_NAMESPACE compatibility rule".
const INNER_NAMESPACE = registry.LEGACY_INNER_NAMESPACE;

function read(rel) {
	const file = path.resolve(ROOT, rel);
	if (!fs.existsSync(file)) return null;
	let text = fs.readFileSync(file, 'utf8');
	if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
	return text;
}

function readTsv(rel) {
	const text = read(rel);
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

function walk(dir, out = []) {
	for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
		const f = path.join(dir, e.name);
		if (e.isDirectory()) walk(f, out);
		else if (e.isFile() && f.endsWith('.cs')) out.push(f);
	}
	return out;
}

// ---------------------------------------------------------------- reference inputs

function loadManifest(text) {
	const entries = [];
	for (const m of String(text).matchAll(/new Entry\("([^"]+)",\s*(\d+),\s*(\d+)\)/g)) {
		entries.push({ name: m[1], raw: Number(m[2]), logical: Number(m[3]) });
	}
	return entries;
}

function loadEnum(text) {
	const byName = new Map();
	const byValue = new Map();
	for (const m of String(text).matchAll(/^\s*(eServer_\w+)\s*=\s*(\d+)\s*[,;]\s*$/gm)) {
		byName.set(m[1], Number(m[2]));
		if (!byValue.has(Number(m[2]))) byValue.set(Number(m[2]), []);
		byValue.get(Number(m[2])).push(m[1]);
	}
	return { byName, byValue };
}

function loadCsvNames(text) {
	const byWire = new Map();
	for (const line of String(text).split(/\r?\n/).slice(1)) {
		const c = line.split('\t');
		if (c.length < 4 || !/^\d+$/.test(c[0])) continue;
		byWire.set(Number(c[0]), { name: c[1], evidence: c[3], candidates: c[4] || '' });
	}
	return byWire;
}

function parseRegisterName(raw) {
	// "eServer_GAME_OPTION_GET_REQ=>eServer_GetGameOption": left is the CSV/client name, right the
	// server enum member actually routed. A plain name means both sides share it.
	const parts = String(raw).split('=>');
	return parts.length > 1 ? { clientName: parts[0].trim(), serverName: parts[1].trim(), crossName: true }
		: { clientName: raw, serverName: raw, crossName: false };
}

function loadRegister(text) {
	const rows = [];
	const re = /(Rx|Tx)\((\d+),\s*(\d+),\s*"([^"]+)",\s*"([^"]+)",\s*EvidenceClass\.(\w+),\s*BodyStatus\.(\w+),\s*CollisionStatus\.(\w+)/g;
	for (const m of String(text).matchAll(re)) {
		const parsed = parseRegisterName(m[3] === undefined ? '' : m[4]);
		rows.push({
			direction: m[1] === 'Rx' ? 'C->S' : 'S->C',
			hook: m[1],
			raw: Number(m[2]),
			logical: Number(m[3]),
			packet_name: m[4],
			client_name: parsed.clientName,
			server_name: parsed.serverName,
			cross_name: parsed.crossName,
			evidence_ref: m[5],
			register_class: m[6],
			register_body: m[7],
			register_collision: m[8],
			claim_source: 'register',
		});
	}
	return rows;
}

// Server-side semantic evidence, read straight out of the shipped source.
function loadDispatchCases(text) {
	const cases = new Set();
	for (const m of String(text).matchAll(/case\s+Opcodes\.(eServer_\w+)\s*:/g)) cases.add(m[1]);
	return cases;
}

function loadEmitters(packetDirRel) {
	const emitters = new Map();
	const files = walk(path.resolve(ROOT, packetDirRel));
	for (const file of files) {
		let text;
		try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
		for (const m of text.matchAll(/WriteOP\(\s*Opcodes\.(eServer_\w+)\s*\)/g)) {
			const name = m[1];
			if (!emitters.has(name)) emitters.set(name, []);
			const rel = path.relative(ROOT, file).replace(/\\/g, '/');
			const line = text.slice(0, m.index).split('\n').length;
			const where = rel + ':' + line;
			if (!emitters.get(name).includes(where)) emitters.get(name).push(where);
		}
	}
	return emitters;
}

// ---------------------------------------------------------------- collision analysis

// Collisions are computed over the whole claim set at once: a single claim cannot know that
// another claim already occupies its key or its target.
function findCollisions(claims) {
	const rxByRaw = new Map();
	const rxByLogical = new Map();
	const txByLogical = new Map();
	const txByRaw = new Map();
	for (const c of claims) {
		const rx = c.direction === 'C->S';
		const keyIn = rx ? c.raw : c.logical;
		const keyOut = rx ? c.logical : c.raw;
		const inMap = rx ? rxByRaw : txByLogical;
		const outMap = rx ? rxByLogical : txByRaw;
		if (!inMap.has(keyIn)) inMap.set(keyIn, []);
		inMap.get(keyIn).push({ pair: c.raw + '->' + c.logical, name: c.server_name, out: keyOut });
		if (!outMap.has(keyOut)) outMap.set(keyOut, []);
		outMap.get(keyOut).push({ pair: c.raw + '->' + c.logical, name: c.server_name, in: keyIn });
	}

	const out = [];
	const report = (kind, direction, value, holders, note) => out.push({
		kind, direction, value,
		claimants: holders.map(h => h.pair + ' ' + h.name).sort().join(' | '),
		claimant_count: holders.length,
		note,
	});

	for (const [dir, map] of [['C->S', rxByRaw], ['S->C', txByLogical]]) {
		for (const [value, holders] of map) {
			const targets = new Set(holders.map(h => h.out));
			if (holders.length > 1 && targets.size > 1) {
				report('ambiguous_target', dir, value, holders,
					'one key is claimed by several pairs; a translate-once resolver could not choose');
			}
		}
	}
	for (const [dir, map] of [['C->S', rxByLogical], ['S->C', txByRaw]]) {
		for (const [value, holders] of map) {
			const sources = new Set(holders.map(h => h.in));
			if (holders.length > 1 && sources.size > 1) report('shared_wire', dir, value, holders,
				'several inputs land on one value; the reverse direction would be ambiguous');
		}
	}
	// Chain risk: an output that is itself an input key elsewhere in the same scope.
	for (const c of claims) {
		const rx = c.direction === 'C->S';
		const keyOut = rx ? c.logical : c.raw;
		const inMap = rx ? rxByRaw : txByLogical;
		if (inMap.has(keyOut) && (rx ? c.raw !== c.logical : c.logical !== c.raw)) {
			report('chain_risk', c.direction, keyOut,
				inMap.get(keyOut).concat([{ pair: c.raw + '->' + c.logical, name: c.server_name, out: keyOut }]),
				'this value is both an output and somebody\'s input; translating twice would corrupt it');
		}
	}
	return out;
}

// Semantic conflicts are disagreements between the name-level sources about the same pairing. They
// are a different animal from numeric collisions: a collision says the resolver could not choose,
// a conflict says two records cannot both be true.
// Shared by the per-claim verdict and the aggregate conflict list so the two cannot drift apart.
function claimConflicts(claim, csvNames, enumByName) {
	const csv = csvNames.get(claim.raw);
	const enumValue = enumByName.get(claim.server_name);
	const hard = [];
	if (enumValue !== undefined && enumValue !== claim.logical) {
		hard.push('name_value_disagreement: Opcodes.cs holds ' + claim.server_name + ' at ' + enumValue
			+ ', this claim says ' + claim.logical);
	}
	if (csv && csv.name !== 'AMBIGUOUS' && !INNER_NAMESPACE.test(csv.name)
		&& csv.name !== claim.server_name && csv.name !== claim.client_name) {
		hard.push('client_spec_names_a_different_packet: the R187237 client table calls wire '
			+ claim.raw + ' ' + csv.name + ', not ' + claim.server_name);
	}
	const innerNamespaceCsv = Boolean(csv && INNER_NAMESPACE.test(csv.name));
	return { hard, innerNamespaceCsv, csvName: csv ? csv.name : '' };
}

function findSemanticConflicts(claims, csvNames, enumByName) {
	const out = [];
	const seen = new Set();
	const add = (kind, direction, value, claimants, note) => {
		const key = kind + '|' + value + '|' + claimants.join('|');
		if (seen.has(key)) return;
		seen.add(key);
		out.push({
			kind, direction, value,
			claimants: claimants.join(' | '), claimant_count: claimants.length, note,
		});
	};
	for (const c of claims) {
		const conf = claimConflicts(c, csvNames, enumByName);
		for (const line of conf.hard) {
			const kind = line.split(':')[0];
			add(kind, c.direction, kind === 'name_value_disagreement' ? c.logical : c.raw,
				[c.server_name + ' <-> ' + line.slice(kind.length + 2).trim()],
				kind === 'name_value_disagreement'
					? 'the pairing would move a value the enum already assigns to a different packet'
					: 'the client opcode table and the claim disagree about what this wire number carries');
		}
		if (conf.innerNamespaceCsv && !INNER_NAMESPACE.test(c.server_name || '')) {
			add('inner_namespace_name_at_outer_wire', 'both', c.raw,
				[c.server_name, 'csv: ' + conf.csvName],
				'this wire number is also a Room-surface opcode number; the CSV row cannot confirm an outer mapping');
		}
	}
	return out;
}

// Every capture on disk was taken with translation off, so each row shows the wire number and the
// server value as the same integer. Where a mapping claim says that integer should have travelled
// as a different wire, the capture is telling us the pairing has never been exercised. That is a
// coverage finding, not a collision: the mapping claims do not compete with one another, and the
// review must not imply that they do.
function findIdentityObservationClashes(reviewRows, classification) {
	const byWire = new Map();
	for (const c of classification) {
		byWire.set(c.direction + '\t' + c.wire_raw, {
			body_completeness: c.body_completeness,
			class: c.class,
			logicals: String(c.logical_values_observed || '').split('|').filter(Boolean).map(Number),
			refs: c.example_record_ids,
		});
	}
	const out = [];
	for (const [key, obs] of byWire) {
		if (obs.logicals.length !== 1) continue;
		const tab = key.indexOf('\t');
		const direction = key.slice(0, tab);
		const wire = Number(key.slice(tab + 1));
		if (!Number.isFinite(wire) || obs.logicals[0] !== wire) continue;
		const rivals = reviewRows.filter(r => r.direction === direction
			&& r.claim_source !== 'captured_wire'
			&& Number(r.raw_wire_opcode) !== Number(r.logical_opcode)
			&& (direction === 'C->S'
				? Number(r.raw_wire_opcode) === wire
				: Number(r.logical_opcode) === wire));
		if (!rivals.length) continue;
		out.push({
			direction,
			observed_wire: wire,
			observed_logical: obs.logicals[0],
			numeric_class: obs.class,
			body_completeness: obs.body_completeness,
			mapping_pairs: rivals.map(r => r.server_name + ' ' + r.raw_wire_opcode + '->' + r.logical_opcode).sort().join(' | '),
			note: 'capture carries ' + wire + ' as itself; the mapping says this value should travel as wire '
				+ rivals.map(r => direction === 'C->S' ? r.logical_opcode : r.raw_wire_opcode).sort().join('/')
				+ ', which is what a pairing that has never been exercised looks like',
			refs: obs.refs,
		});
	}
	return out.sort((a, b) => a.direction.localeCompare(b.direction) || a.observed_wire - b.observed_wire);
}

function collisionIndex(collsisions) {
	const byKey = new Map();
	for (const c of collsisions) {
		const k = c.direction + '\t' + c.value;
		if (!byKey.has(k)) byKey.set(k, []);
		byKey.get(k).push(c.kind);
	}
	return byKey;
}

// ---------------------------------------------------------------- review

function reviewClaim(claim, ctx) {
	const { csvNames, enumByName, enumByValue, dispatchCases, emitters, numericByWire, registerByWire } = ctx;

	const rx = claim.direction === 'C->S';
	const identity = claim.raw === claim.logical;
	const numeric = numericByWire.get(claim.direction + '\t' + claim.raw);
	// A wire can be seen on the socket that the claim does not name. That is not evidence for the
	// claim, but the review has to say so instead of reporting a bare UNKNOWN.
	const opposite = numericByWire.get((rx ? 'S->C' : 'C->S') + '\t' + claim.raw);
	const csv = csvNames.get(claim.raw);
	const enumValue = enumByName.get(claim.server_name);
	const enumNamesAtLogical = enumByValue.get(claim.logical) || [];
	const namesMatchEnum = enumValue === claim.logical;
	const handledByDispatch = rx && dispatchCases.has(claim.server_name);
	const emittedBySource = !rx && (emitters.get(claim.server_name) || []).length > 0;
	const nameLevelAgreement = csv && csv.name !== 'AMBIGUOUS'
		&& (csv.name === claim.client_name || csv.name === claim.server_name);
	const conflicts = claimConflicts(claim, csvNames, enumByName);

	const missing = [];
	const notes = [];

	// --- semantic axis. A capture only ever raises this for a reshuffled pairing, and only when
	// the capture actually exercised the translation (mapping_applied=true). Identity pairs have
	// no pairing to exercise, so their semantic question is "which packet lives at this wire",
	// which a packet dump can never answer; those stop at SOURCE_VERIFIED.
	let semantic = 'NAME_MATCHED';
	// Three independent guards on the semantic ladder, all from the Increment 8 spec:
	//  * an inner-namespace (Room-surface) name landing on this wire is not an outer name, so it
	//    cannot turn a captured number into a confirmed outer pairing;
	//  * a claim whose own name is a Room-surface name is not a statement about the outer protocol,
	//    however complete the capture sitting on that wire number is;
	//  * a capture row whose own scope states a namespace other than the outer protocol is not
	//    outer-protocol evidence at all.
	const innerNameAtWire = Boolean(conflicts.innerNamespaceCsv);
	const claimNameIsInner = INNER_NAMESPACE.test(claim.server_name || '');
	const scopeStatesOtherNamespace = Boolean(numeric)
		&& String(numeric.namespace_basises).split('|').includes('other')
		&& !String(numeric.namespace_basises).split('|').includes('outer');
	if (numeric && numeric.class === 'CONFLICT') semantic = 'CONFLICT';
	else if (conflicts.hard.length) semantic = 'CONFLICT';
	else if (!identity && numeric && numeric.mapping_exercised_matches(claim)
		&& !innerNameAtWire && !claimNameIsInner && !scopeStatesOtherNamespace) semantic = 'CAPTURE_CONFIRMED';
	else if (handledByDispatch || emittedBySource) semantic = 'SOURCE_VERIFIED';

	for (const c of conflicts.hard) missing.push('resolve the source conflict: ' + c);

	if (semantic !== 'CAPTURE_CONFIRMED') {
		missing.push(identity
			? 'identity pair has no Wire->Logical mapping to confirm; the semantic claim needs an '
				+ 'authoritative R187237 client opcode name table for wire ' + claim.raw + ' (blocker E4)'
			: 'a capture row with mapping_applied=true whose raw ' + claim.raw + ' resolves to logical ' + claim.logical);
	}
	if (rx ? !handledByDispatch : !emittedBySource) {
		missing.push(rx
			? 'an RX dispatch case for ' + claim.server_name + ' in ClientConnection.cs; none exists, so either the'
				+ ' server does not handle this name on the client socket or the register declares the wrong direction'
			: 'a TX emitter that writes ' + claim.server_name + ' under AgentServer.Packet.Send');
	}
	if (!namesMatchEnum) {
		missing.push('the claimed logical ' + claim.logical + ' is '
			+ (enumNamesAtLogical.length ? 'held by ' + enumNamesAtLogical.join('/') : 'not present in the Agent Opcodes enum')
			);
	}
	if (!nameLevelAgreement) {
		missing.push('no CSV/client-spec name at wire ' + claim.raw + ' agrees with the claimed name');
	}
	if (claim.cross_name) notes.push('cross_name_route: client name ' + claim.client_name + ' vs server enum ' + claim.server_name);
	if (csv && csv.name !== claim.client_name && csv.name !== 'AMBIGUOUS') {
		notes.push('csv_name_at_raw_is_' + csv.name);
	}
	if (conflicts.innerNamespaceCsv) {
		notes.push('csv_name_from_inner_namespace');
		missing.push('confirmation that this wire belongs to the outer protocol, not the Room surface');
	}
	if (scopeStatesOtherNamespace) {
		notes.push('captured_scope_is_not_the_outer_namespace');
		missing.push('a capture row for wire ' + claim.raw + ' whose scope states AgentServer/OuterGameProtocol');
	}
	if (claimNameIsInner) {
		notes.push('claimed_name_from_inner_namespace');
		missing.push('a name that belongs to AgentServer/OuterGameProtocol; '
			+ claim.server_name + ' is a Room-surface member, so this claim is not about the outer protocol');
	}
	if (claim.logical_unresolved) {
		notes.push('claimed_logical_is_the_observed_value_not_a_derived_pairing');
		missing.push('a client-side or server-side source that pairs wire ' + claim.raw + ' with a named packet');
	}
	if (!numeric && opposite) {
		notes.push('wire_observed_only_in_opposite_direction_' + (rx ? 'S->C' : 'C->S'));
		missing.push('a capture row on the ' + claim.direction + ' socket for wire ' + claim.raw
			+ ' (the register declares this direction, the capture only shows the other one)');
	}

	// --- body axis (only meaningful when something was captured)
	const bodyComplete = numeric && (numeric.body_completeness === 'complete_bodies_present'
		|| numeric.body_completeness === 'mixed_complete_and_truncated');
	if (numeric && !bodyComplete) missing.push('a full-length captured body for this wire (ProtocolCaptureFullBody)');

	// --- collision axis
	const collisions = collisionKeysFor(claim, ctx.collisionsByKey);
	if (collisions.length) notes.push('collisions: ' + collisions.join(','));

	// --- promotion decision
	const blocked = [];
	if (semantic !== 'CAPTURE_CONFIRMED') {
		blocked.push(identity
			? 'identity pairing is name/spec-level only, no client opcode table confirms it'
			: 'semantic mapping not capture-confirmed');
	}
	if (semantic === 'NAME_MATCHED') blocked.push('only name-level sources agree');
	if (!nameLevelAgreement) blocked.push('client spec does not name this wire as the claimed packet');
	if (!bodyComplete) blocked.push('no provably complete captured body');
	if (conflicts.innerNamespaceCsv) {
		blocked.push('the only name at this wire is a Room-surface name, which does not confirm an outer mapping');
	}
	if (claimNameIsInner) {
		blocked.push('the claimed name is itself a Room-surface name, so the claim is not an outer-protocol mapping');
	}
	if (scopeStatesOtherNamespace) {
		blocked.push('the capture at this wire states a different namespace than AgentServer/OuterGameProtocol');
	}
	if (collisions.length) blocked.push('collision ' + collisions.join('+'));
	if (conflicts.hard.length) {
		blocked.push('semantic conflict ' + conflicts.hard.map(c => c.split(':')[0]).join('+'));
	}
	const allowed = blocked.length === 0;

	const registerRow = registerByWire.get(claim.direction + '\t' + claim.raw);

	return {
		process: PROCESS,
		namespace: NAMESPACE,
		direction: claim.direction,
		hook: rx ? 'Rx' : 'Tx',
		packet_name: claim.packet_name || claim.server_name,
		client_name: claim.client_name,
		server_name: claim.server_name,
		raw_wire_opcode: claim.raw,
		logical_opcode: claim.logical,
		mapping_kind: claim.raw === claim.logical ? 'identity' : (claim.cross_name ? 'reshuffled_cross_name' : 'reshuffled'),
		claim_source: claim.claim_source,
		pkt_len_distinct: numeric ? numeric.pkt_len_distinct : '',
		pkt_len_min: numeric ? numeric.pkt_len_min : '',
		pkt_len_max: numeric ? numeric.pkt_len_max : '',
		body_completeness: numeric ? numeric.body_completeness : 'not_captured',
		numeric_class: numeric ? numeric.class : 'UNKNOWN',
		numeric_support: numeric ? numeric.support : '0',
		numeric_capture_refs: numeric ? numeric.refs : '',
		numeric_logicals_observed: numeric ? numeric.logicals.join('|') : '',
		numeric_opposite_refs: opposite ? opposite.class + '@' + opposite.refs : '',
		semantic_class: semantic,
		server_side_source_evidence: handledByDispatch ? 'dispatch_case'
			: (emittedBySource ? 'emitter ' + (emitters.get(claim.server_name) || []).slice(0, 2).join(',') : 'none_found'),
		csv_name_at_raw: csv ? csv.name : '',
		csv_name_evidence: csv ? csv.evidence : '',
		enum_value_of_server_name: enumValue === undefined ? '' : enumValue,
		enum_names_at_claimed_logical: enumNamesAtLogical.join('/'),
		collisions: collisions.join('|'),
		semantic_conflicts: conflicts.hard.join(' ; '),
		name_namespace_basis: INNER_NAMESPACE.test(claim.server_name || '') ? 'RoomSurfaceName' : 'OuterName',
		missing_promotion_requirements: missing.join(' ; '),
		blocked_because: blocked.join(' ; '),
		promotion_allowed: allowed ? 'yes' : 'no',
		register_claim_class: registerRow ? registerRow.register_class : '',
		register_claim_body: registerRow ? registerRow.register_body : '',
		register_evidence_ref: (registerRow && registerRow.evidence_ref) || claim.evidence_ref || '',
		notes: notes.join(' ; '),
	};
}

function collisionKeysFor(claim, byKey) {
	const rx = claim.direction === 'C->S';
	// A claim inherits the collisions recorded against its own input key, its output value, and
	// its direction-scoped wire: chain risk and shared-wire findings live on different keys.
	const keys = [claim.direction + '\t' + claim.raw, claim.direction + '\t' + claim.logical];
	const hits = new Set();
	for (const k of keys) for (const c of (byKey.get(k) || [])) hits.add(c);
	if (rx) hits.delete('shared_wire'); else hits.delete('ambiguous_target');
	return [...hits].sort();
}

// ---------------------------------------------------------------- output

function tsv(rows, columns) {
	const esc = v => String(v === undefined || v === null ? '' : v).replace(/[\t\r\n]/g, ' ');
	return [columns.join('\t'), ...rows.map(r => columns.map(c => esc(r[c])).join('\t'))].join('\r\n') + '\r\n';
}

const REVIEW_COLUMNS = [
	'process', 'namespace', 'direction', 'hook', 'packet_name', 'client_name', 'server_name',
	'raw_wire_opcode', 'logical_opcode', 'mapping_kind', 'claim_source',
	'numeric_class', 'numeric_support', 'numeric_capture_refs', 'numeric_logicals_observed',
	'numeric_opposite_refs', 'semantic_class',
	'server_side_source_evidence', 'csv_name_at_raw', 'csv_name_evidence',
	'enum_value_of_server_name', 'enum_names_at_claimed_logical', 'semantic_conflicts', 'name_namespace_basis',
	'pkt_len_min', 'pkt_len_max', 'pkt_len_distinct', 'body_completeness',
	'collisions', 'missing_promotion_requirements', 'blocked_because', 'promotion_allowed',
	'register_claim_class', 'register_claim_body', 'register_evidence_ref', 'notes',
];

function toMarkdown(review, tallies, collisions, semanticConflicts, identityClashes) {
	const scope = review.filter(r => r.claim_source === 'register');
	const lines = [];
	lines.push('# Task 12 Increment 8 — Part C offline evidence-promotion review');
	lines.push('');
	lines.push('Generated by `tools/promotion_review.js`. Read-only over every input; nothing under');
	lines.push('`AgentServer/` was modified and no mapping was activated.');
	lines.push('');
	lines.push('## The two axes are kept apart');
	lines.push('');
	lines.push('| axis | question it answers | what raises it |');
	lines.push('|---|---|---|');
	lines.push('| numeric observation | was this wire number seen, with what body? | more captures, full-body capture |');
	lines.push('| semantic mapping | is the Wire → Logical pairing itself established? | a capture that actually exercised the translation, or an explicit client-side spec |');
	lines.push('');
	lines.push('A complete body raises only the first axis. Every capture on disk was taken with');
	lines.push('`EnableRxTranslation=false` / `EnableTxTranslation=false`, so each RX row resolves to');
	lines.push('itself and no pairing was ever exercised — that is why the promotion count below is zero.');
	lines.push('');
	lines.push('## Tallies');
	lines.push('');
	lines.push('| claim set | count |');
	lines.push('|---|---|');
	for (const [k, v] of Object.entries(tallies.claims)) lines.push(`| ${k} | ${v} |`);
	lines.push('');
	const sourceNames = Object.keys(tallies.claims);
	const classTable = (label, field, perSource) => {
		const rows = Object.keys(perSource).sort();
		lines.push('| ' + label + ' | ' + sourceNames.join(' | ') + ' |');
		lines.push('|---|' + sourceNames.map(() => '---|').join(''));
		for (const cls of rows) {
			lines.push('| ' + cls + ' | ' + sourceNames.map(s => {
				const bucket = tallies.by_claim_source[s] || {};
				return (bucket[field] || {})[cls] || 0;
			}).join(' | ') + ' |');
		}
		lines.push('');
	};
	classTable('semantic class', 'semantic', tallies.semantic);
	classTable('numeric class', 'numeric', tallies.numeric);
	lines.push('### Why each promotion is blocked');
	lines.push('');
	lines.push('| blocking reason | claims affected |');
	lines.push('|---|---|');
	for (const [k, v] of Object.entries(tallies.blocked_reasons)) lines.push(`| ${k} | ${v} |`);
	lines.push('');
	lines.push('| collision kind | findings |');
	lines.push('|---|---|');
	for (const [k, v] of Object.entries(tallies.collisions_by_kind)) lines.push(`| ${k} | ${v} |`);
	lines.push('');
	lines.push(`Collisions detected: ${collisions.length}. Claims with promotion allowed: ${tallies.allowed} `
		+ '(automatic promotions: 0 — this tool never promotes).');
	lines.push('');
	lines.push('## Register-scope claims (login/lobby surface)');
	lines.push('');
	lines.push('Every claim the curated register makes, with the independent evidence the review could find.');
	lines.push('');
	lines.push('| dir | raw → logical | name | numeric | semantic | source evidence | body | collisions | allowed | why not |');
	lines.push('|---|---|---|---|---|---|---|---|---|---|');
	for (const r of scope) {
		lines.push(`| ${r.direction} | ${r.raw_wire_opcode} → ${r.logical_opcode} | ${r.server_name} | ${r.numeric_class}`
			+ ` | ${r.semantic_class} | ${r.server_side_source_evidence} | ${r.body_completeness}`
			+ ` | ${r.collisions || '-'} | ${r.promotion_allowed} | ${r.blocked_because || '-'} |`);
	}
	lines.push('');
	lines.push('## Per-claim missing requirements (register scope)');
	lines.push('');
	for (const r of scope) {
		lines.push(`### ${r.direction} ${r.raw_wire_opcode} → ${r.logical_opcode} — ${r.packet_name}`);
		lines.push('');
		lines.push(`- mapping kind: ${r.mapping_kind}; claim source: ${r.claim_source}`);
		lines.push(`- numeric: ${r.numeric_class} from ${r.numeric_support} capture row(s), refs ${r.numeric_capture_refs || 'none'}, `
			+ `pkt_len ${r.pkt_len_min || '?'}..${r.pkt_len_max || '?'} (${r.pkt_len_distinct || 0} distinct), body ${r.body_completeness}`);
		lines.push(`- semantic: ${r.semantic_class}; server side: ${r.server_side_source_evidence}`);
		lines.push(`- CSV name at raw ${r.raw_wire_opcode}: ${r.csv_name_at_raw || '(none)'} [${r.csv_name_evidence || 'no csv row'}]`);
		lines.push(`- enum: \`${r.server_name}\` = ${r.enum_value_of_server_name || '(absent)'}, logical ${r.logical_opcode} is held by ${r.enum_names_at_claimed_logical || '(nobody)'}`);
		lines.push(`- register asserts: ${r.register_claim_class || '(none)'} / body ${r.register_claim_body || '(none)'} / ref ${r.register_evidence_ref || '(none)'}`);
		lines.push(`- missing: ${r.missing_promotion_requirements || '(nothing)'}`);
		lines.push(`- blocked because: ${r.blocked_because || '(not blocked)'}`);
		if (r.notes) lines.push(`- notes: ${r.notes}`);
		lines.push('');
	}
	lines.push('## Captures that show a pairing was never exercised');
	lines.push('');
	lines.push('With both gates off, every row carries its own number: `wire 1800` arrives and is read as');
	lines.push('logical `1800`. Where a mapping claim says that value should have travelled as a different');
	lines.push('wire, the capture is not contradicting the mapping — it is showing that no packet has ever');
	lines.push('been sent through it. These are the rows that a post-activation capture has to turn into');
	lines.push('`mapping_applied=true`; none of them is a collision between mappings.');
	lines.push('');
	if (!identityClashes.length) lines.push('None detected.');
	else {
		lines.push('| dir | wire seen | read as | body | mapping claims for that value | what it means |');
		lines.push('|---|---|---|---|---|---|');
		const shown = identityClashes.slice(0, 40);
		for (const c of shown) {
			lines.push(`| ${c.direction} | ${c.observed_wire} | ${c.observed_logical} | ${c.body_completeness} `
				+ `| ${c.mapping_pairs} | ${c.note} |`);
		}
		if (identityClashes.length > shown.length) {
			lines.push(`| _(truncated: ${identityClashes.length - shown.length} more, all in `
				+ '`capture_vs_mapping.tsv`)_ | | | | | |');
		}
	}
	lines.push('');
	lines.push('## Collisions');
	lines.push('');
	if (!collisions.length) lines.push('None detected across the reviewed claim set.');
	else {
		lines.push('| kind | direction | value | claimants | note |');
		lines.push('|---|---|---|---|---|');
		const shown = collisions.slice(0, 60);
		for (const c of shown) lines.push(`| ${c.kind} | ${c.direction} | ${c.value} | ${c.claimants} | ${c.note} |`);
		if (collisions.length > shown.length) {
			lines.push(`| _(truncated: ${collisions.length - shown.length} more findings, all of them `
				+ 'in `collisions.tsv`)_ | | | | |');
		}
	}
	lines.push('');
	lines.push('## Semantic conflicts between the name-level sources');
	lines.push('');
	lines.push('Numeric collisions say a resolver could not choose; these say two records about the same');
	lines.push('pairing cannot both be true. A Room-surface name sitting on an outer wire number is listed');
	lines.push('separately because it is not a conflict about the outer mapping — it simply proves nothing');
	lines.push('about it, and must never be read as a semantic confirmation.');
	lines.push('');
	if (!semanticConflicts.length) lines.push('None detected.');
	else {
		lines.push('| kind | direction | value | claimants | note |');
		lines.push('|---|---|---|---|---|');
		const shown = semanticConflicts.slice(0, 40);
		for (const c of shown) lines.push(`| ${c.kind} | ${c.direction} | ${c.value} | ${c.claimants} | ${c.note} |`);
		if (semanticConflicts.length > shown.length) {
			lines.push(`| _(truncated: ${semanticConflicts.length - shown.length} more, all in `
				+ '`semantic_conflicts.tsv`)_ | | | | |');
		}
	}
	lines.push('');
	lines.push('## Entries that still sit at NAME_MATCHED');
	lines.push('');
	const nameMatched = review.filter(r => r.semantic_class === 'NAME_MATCHED');
	lines.push(`${nameMatched.length} of ${review.length} reviewed claims are still name-level only, i.e. nothing`
		+ ' on the server side proves which packet lives at that wire. The full list is written to'
		+ ' `name_matched_entries.tsv` (same columns as `promotion_review.tsv`) so the set can be filtered,'
		+ ' counted and re-checked without re-running the review.');
	lines.push('');
	lines.push('| dir | raw → logical | name | source | numeric | body | what is missing |');
	lines.push('|---|---|---|---|---|---|---|');
	const nmShown = nameMatched.slice(0, 40);
	for (const r of nmShown) {
		lines.push(`| ${r.direction} | ${r.raw_wire_opcode} → ${r.logical_opcode} | ${r.server_name} | ${r.claim_source}`
			+ ` | ${r.numeric_class} | ${r.body_completeness} | ${r.missing_promotion_requirements} |`);
	}
	if (nameMatched.length > nmShown.length) {
		lines.push(`| _(truncated: ${nameMatched.length - nmShown.length} more, all in `
			+ '`name_matched_entries.tsv`)_ | | | | | | |');
	}
	lines.push('');
	lines.push('## The rest of the claim set');
	lines.push('');
	lines.push('Every manifest pairing (identity and reshuffled) is reviewed in both directions, plus the'
		+ ' curated register rows. `promotion_review.tsv` holds all of them with the same columns; the'
		+ ' reshuffled pairs outside the login surface are enumerated so nothing is hidden, but none of'
		+ ' them is a login-surface blocker and none is promotable on name evidence alone.');
	lines.push('');
	return lines.join('\r\n');
}

function main() {
	const classification = readTsv(path.join(EVIDENCE, 'evidence_classification.tsv'));
	if (!classification) {
		console.error('Part B output not found: run node tools/evidence_classify.js first (expected '
			+ path.join(EVIDENCE, 'evidence_classification.tsv') + ')');
		process.exitCode = 2;
		return;
	}
	const manifestText = read(MANIFEST_CS);
	const registerText = read(REGISTER_CS);
	const enumText = read(OPCODES_CS);
	const csvText = read(NAME_TABLE);
	const dispatchText = read(DISPATCH_CS);
	if (!manifestText || !registerText || !enumText || !csvText || !dispatchText) {
		console.error('a required reference input is missing; aborting rather than reviewing against partial sources');
		process.exitCode = 2;
		return;
	}

	const manifest = loadManifest(manifestText);
	const register = loadRegister(registerText);
	const en = loadEnum(enumText);
	const csvNames = loadCsvNames(csvText);
	const dispatchCases = loadDispatchCases(dispatchText);
	const emitters = loadEmitters(PACKET_DIR);

	// Part B gives the numeric axis per (direction, wire); mapping_applied=true plus a matching
	// logical is what would make a pairing capture-confirmed, so keep that lookup explicit.
	const numericByWire = new Map();
	for (const c of classification) {
		const logicals = String(c.logical_values_observed || '').split('|').filter(Boolean);
		const mapping = String(c.mapping_applied || '').split('|').filter(Boolean);
		numericByWire.set(c.direction + '\t' + c.wire_raw, {
			class: c.class,
			body_completeness: c.body_completeness,
			namespace_basises: c.namespace_basises || '',
			pkt_len_distinct: c.pkt_len_distinct,
			pkt_len_min: '',
			pkt_len_max: '',
			support: String(Number(c.capture_support_protocol_dump) + Number(c.capture_support_opcodes_seen)
				+ Number(c.capture_support_intercept)),
			refs: c.example_record_ids,
			logicals: logicals,
			mapping_exercised_matches(claim) {
				if (this.class === 'CONFLICT') return false;
				if (!mapping.includes('true')) return false;
				return logicals.includes(String(claim.logical));
			},
		});
	}

	// Length detail lives in the observations file; join it in rather than re-deriving it here.
	const observations = readTsv(path.join(EVIDENCE, 'opcode_observations.tsv')) || [];
	for (const o of observations) {
		const n = numericByWire.get(o.direction + '\t' + o.wire_raw);
		if (n) { n.pkt_len_min = o.pkt_len_min; n.pkt_len_max = o.pkt_len_max; }
	}

	const registerByWire = new Map(register.map(r => [r.direction + '\t' + r.raw, r]));

	// Claims: the register (login surface) plus every manifest pairing, including the identity
	// pairs. Excluding identity pairs would hide exactly the entries that sit at NAME_MATCHED, and
	// an identity pairing is still a claim about which packet lives at that wire number.
	const claims = register.slice();
	const registerKeys = new Set(register.map(r => r.direction + '\t' + r.raw + '\t' + r.logical));
	for (const e of manifest) {
		for (const direction of ['C->S', 'S->C']) {
			const key = direction + '\t' + e.raw + '\t' + e.logical;
			if (registerKeys.has(key)) continue;
			const csv = csvNames.get(e.raw);
			claims.push({
				direction, raw: e.raw, logical: e.logical,
				packet_name: e.name, client_name: e.name, server_name: e.name,
				cross_name: false, claim_source: e.raw === e.logical ? 'manifest_identity' : 'manifest_backlog',
				evidence_ref: 'R187237OpcodeTable.cs Entry(' + e.raw + ',' + e.logical + ')'
					+ (csv ? '; csv name ' + csv.name : ''),
			});
		}
	}

	// Wires the captures show that no mapping claim covers are evidence too, and they are the ones
	// nobody would have thought to ask about. Review them as claims of their own. A wire that some
	// register or manifest pairing already covers is not re-listed: its pairing is reviewed there.
	const claimKeys = new Set(claims.map(c => c.direction + '\t' + c.raw));
	for (const c of classification) {
		if (claimKeys.has(c.direction + '\t' + c.wire_raw)) continue;
		const csv = csvNames.get(Number(c.wire_raw));
		// The observed logical value equals the wire number only because translation is off, so it
		// is not a pairing. Pair the wire with the enum value of the client-table name when that
		// name is the Agent server's to know, and say so when it is not.
		const named = csv ? en.byName.get(csv.name) : undefined;
		const observed = String(c.logical_values_observed || '').split('|').filter(Boolean).map(Number);
		const logical = named === undefined
			? (observed.length === 1 ? observed[0] : c.logical_values_observed)
			: named;
		claimKeys.add(c.direction + '\t' + c.wire_raw);
		claims.push({
			direction: c.direction, raw: Number(c.wire_raw), logical: Number.isFinite(logical) ? logical : logical,
			packet_name: csv ? csv.name : '', client_name: csv ? csv.name : '', server_name: csv ? csv.name : '',
			cross_name: false, claim_source: 'captured_wire',
			logical_unresolved: named === undefined,
			evidence_ref: 'evidence_classification.tsv row ' + c.direction + ' wire ' + c.wire_raw
				+ ' class ' + c.class + (csv ? '; client table name ' + csv.name : ''),
		});
	}
	const mappingClaims = claims.filter(c => c.claim_source !== 'captured_wire');
	const collisions = findCollisions(mappingClaims);
	const semanticConflicts = findSemanticConflicts(claims, csvNames, en.byName);
	const ctx = {
		csvNames, enumByName: en.byName, enumByValue: en.byValue, dispatchCases, emitters,
		numericByWire, registerByWire, collisionsByKey: collisionIndex(collisions),
	};
	const review = claims.map(c => reviewClaim(c, ctx)).sort((a, b) =>
		(a.claim_source === b.claim_source ? 0 : a.claim_source === 'register' ? -1 : 1)
		|| a.direction.localeCompare(b.direction) || a.raw_wire_opcode - b.raw_wire_opcode);

	const identityClashes = findIdentityObservationClashes(review, classification);

	const bySource = source => review.filter(r => r.claim_source === source);
	const count = (rows, f) => rows.reduce((a, r) => { const k = f(r); a[k] = (a[k] || 0) + 1; return a; }, {});
	const blockedReasons = {};
	for (const r of review) {
		for (const reason of String(r.blocked_because || '').split(' ; ').filter(Boolean)) {
			blockedReasons[reason] = (blockedReasons[reason] || 0) + 1;
		}
	}
	const byClaimSource = {};
	for (const source of Object.keys(count(review, r => r.claim_source))) {
		byClaimSource[source] = {
			claims: bySource(source).length,
			semantic: count(bySource(source), r => r.semantic_class),
			numeric: count(bySource(source), r => r.numeric_class),
		};
	}
	const tallies = {
		claims: count(review, r => r.claim_source),
		semantic: count(review, r => r.semantic_class),
		numeric: count(review, r => r.numeric_class),
		by_claim_source: byClaimSource,
		collisions_by_kind: count(collisions, c => c.kind),
		semantic_conflicts_by_kind: count(semanticConflicts, c => c.kind),
		identity_observation_clashes: identityClashes.length,
		name_matched_claims: review.filter(r => r.semantic_class === 'NAME_MATCHED').length,
		blocked_reasons: blockedReasons,
		allowed: review.filter(r => r.promotion_allowed === 'yes').length,
	};

	fs.mkdirSync(EVIDENCE, { recursive: true });
	const write = (name, text) => fs.writeFileSync(path.join(EVIDENCE, name), text, 'utf8');
	write('promotion_review.tsv', tsv(review, REVIEW_COLUMNS));
	write('name_matched_entries.tsv', tsv(review.filter(r => r.semantic_class === 'NAME_MATCHED'), REVIEW_COLUMNS));
	write('collisions.tsv', tsv(collisions, ['kind', 'direction', 'value', 'claimant_count', 'claimants', 'note']));
	write('capture_vs_mapping.tsv', tsv(identityClashes,
		['direction', 'observed_wire', 'observed_logical', 'numeric_class', 'body_completeness', 'mapping_pairs', 'note', 'refs']));
	write('semantic_conflicts.tsv', tsv(semanticConflicts, ['kind', 'direction', 'value', 'claimant_count', 'claimants', 'note']));
	write('promotion_review.md', toMarkdown(review, tallies, collisions, semanticConflicts, identityClashes));
	write('promotion_review_summary.json', JSON.stringify({
		tool_version: 'promotion-review/1',
		process: PROCESS,
		namespace: NAMESPACE,
		numeric_scale: NUMERIC,
		runtime_modified: false,
		manifest_modified: false,
		automatic_promotions: 0,
		promotions_allowed: tallies.allowed,
		tallies,
		reference_inputs: {
			manifest_entries: manifest.length,
			register_claims: register.length,
			csv_name_rows: csvNames.size,
			agent_enum_members: en.byName.size,
			dispatch_cases: dispatchCases.size,
			emitter_names: emitters.size,
		},
		axes: {
			numeric: 'was the wire number seen, and with what body (Part B)',
			semantic: 'is the Wire->Logical pairing established; a complete body cannot raise it',
		},
	}, null, 1));

	console.log('promotion_review');
	console.log(`claims          : ${JSON.stringify(tallies.claims)}`);
	console.log(`semantic classes : ${JSON.stringify(tallies.semantic)}`);
	console.log(`numeric classes  : ${JSON.stringify(tallies.numeric)}`);
	console.log(`collisions      : ${collisions.length}`);
	console.log(`allowed         : ${tallies.allowed} (automatic promotions: 0)`);
	console.log(`out             : ${path.relative(ROOT, EVIDENCE).replace(/\\/g, '/')}`);
}

module.exports = {
	loadManifest, loadEnum, loadCsvNames, loadRegister, loadDispatchCases,
	findCollisions, findSemanticConflicts, claimConflicts, reviewClaim, parseRegisterName,
	INNER_NAMESPACE, NUMERIC, PROCESS, NAMESPACE,
};

if (require.main === module) main();
