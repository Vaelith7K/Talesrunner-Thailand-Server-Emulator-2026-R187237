// Task 12 Increment 9C (DG-01 requirement 4, ADR-12-3) — the offline view of the ONE namespace
// registry.
//
// The admission catalog resolves namespaces through
// AgentServer/AgentServer.Structuring.Opcode/ProtocolNamespaceRegistry.cs. The offline tools used to
// keep their own copies of the same facts (a hardcoded scope pair, two slightly different inner-name
// prefix regexes). That is exactly the "two independently maintained registries" failure this
// increment forbids, so every offline consumer now parses the C# declaration instead:
//
//   node tools/namespace_registry.js            print the parsed registry + consistency checks
//   node tools/namespace_registry.js --check    exit non-zero on any drift or unparseable row
//   node tools/namespace_registry.js --emit FILE write the canonical digest the C# suite compares to
//
// Nothing here activates a mapping, and nothing here writes outside the evidence directory (only with
// --emit). The parser reads source text; it never executes or modifies it.
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const REGISTRY_REL = path.join('AgentServer', 'AgentServer.Structuring.Opcode', 'ProtocolNamespaceRegistry.cs');
// Field order of the Ns(...) factory in ProtocolNamespaceRegistry.cs. A registry row that changes
// shape must change here too, and --check fails loudly rather than mis-parsing.
const FIELDS = ['id', 'aliases', 'source', 'duplicates', 'owner', 'transport', 'underlying',
	'repMin', 'repMax', 'declaredMin', 'declaredMax', 'memberCount', 'ceiling', 'writeMax',
	'namePattern', 'evidenceRef'];

function readSource() {
	const file = path.resolve(ROOT, REGISTRY_REL);
	if (!fs.existsSync(file)) throw new Error('registry source not found: ' + REGISTRY_REL);
	let text = fs.readFileSync(file, 'utf8');
	if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
	return text;
}

// ---------------------------------------------------------------- text scanning

// Split a call-argument list on top-level commas, honouring strings, chars and nested brackets.
function splitTop(text, sep) {
	const out = [];
	let depth = 0, start = 0, inStr = null;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (inStr) {
			if (c === '\\') i++;
			else if (c === inStr) inStr = null;
			continue;
		}
		if (c === '"' || c === '\'') { inStr = c; continue; }
		if (c === '(' || c === '[' || c === '{') depth++;
		else if (c === ')' || c === ']' || c === '}') depth--;
		else if (c === sep && depth === 0) { out.push(text.slice(start, i)); start = i + 1; }
	}
	out.push(text.slice(start));
	return out;
}

// Collect every `Ns(...)` argument list at the top level of the Build() array literal.
function collectRows(body) {
	const rows = [];
	for (let i = 0; i < body.length; i++) {
		if (body[i] !== 'N' || body[i + 1] !== 's' || body[i + 2] !== '(') continue;
		let depth = 0, inStr = null, j = i + 2;
		for (; j < body.length; j++) {
			const c = body[j];
			if (inStr) {
				if (c === '\\') j++;
				else if (c === inStr) inStr = null;
				continue;
			}
			if (c === '"' || c === '\'') { inStr = c; continue; }
			if (c === '(') depth++;
			else if (c === ')') { depth--; if (depth === 0) break; }
		}
		rows.push(body.slice(i + 3, j));
		i = j;
	}
	return rows;
}

function unquote(text) {
	const m = /^"((?:[^"\\]|\\.)*)"$/.exec(text);
	if (!m) return null;
	return m[1].replace(/\\(.)/g, (all, ch) => (ch === 'n' ? '\n' : ch === 't' ? '\t' : ch === 'r' ? '\r' : ch));
}

// Evaluate one argument expression out of the four forms the registry actually uses.
function evalArg(raw, consts, ctxName) {
	const text = raw.trim();
	if (text === '') throw new Error(ctxName + ': empty argument');
	if (text === 'null') return null;
	if (/^-?\d+L?$/.test(text)) return Number(text.replace(/L$/, ''));
	if (text === 'long.MinValue') return Number.NEGATIVE_INFINITY;
	if (text === 'long.MaxValue') return Number.POSITIVE_INFINITY;
	if (/^new\s*\[\s*\]\s*\{/.test(text)) {
		const inner = text.slice(text.indexOf('{') + 1, text.lastIndexOf('}'));
		return splitTop(inner, ',').map(a => a.trim()).filter(a => a !== '')
			.map(a => evalArg(a, consts, ctxName));
	}
	const one = /^"((?:[^"\\]|\\.)*)"$/;
	if (one.test(text) || text.indexOf('+') >= 0) {
		// a literal, or a concatenation of literals and registered consts, e.g. OuterAlias + "|Opcodes"
		return splitTop(text, '+').map(part => {
			const s = unquote(part.trim());
			if (s !== null) return s;
			const id = part.trim();
			if (Object.prototype.hasOwnProperty.call(consts, id)) return consts[id];
			throw new Error(ctxName + ': unsupported expression in string argument: ' + id);
		}).join('');
	}
	const ident = /^([A-Za-z_][A-Za-z0-9_.]*)$/.exec(text);
	if (ident) {
		const name = ident[1];
		if (Object.prototype.hasOwnProperty.call(consts, name)) return consts[name];
		if (/^ProtocolTransport\./.test(name)) return name.split('.').pop();
		if (/^(long|ushort|int)\./.test(name)) return name.split('.').pop();
		throw new Error(ctxName + ': unresolved identifier argument "' + name + '" - the parser only '
			+ 'knows registry consts, ProtocolTransport members and numeric literals');
	}
	throw new Error(ctxName + ': unsupported argument form: ' + text);
}

function parse(text) {
	const consts = {};
	for (const m of text.matchAll(/public const string (\w+) = "([^"]*)";/g)) consts[m[1]] = m[2];
	const start = text.indexOf('return new[]');
	if (start < 0) throw new Error('registry Build() body not found in ' + REGISTRY_REL);
	const open = text.indexOf('{', start);
	let depth = 0, close = -1, inStr = null;
	for (let i = open; i < text.length; i++) {
		const c = text[i];
		if (inStr) { if (c === '\\') i++; else if (c === inStr) inStr = null; continue; }
		if (c === '"' || c === '\'') { inStr = c; continue; }
		if (c === '{') depth++;
		else if (c === '}') { depth--; if (depth === 0) { close = i; break; } }
	}
	if (close < 0) throw new Error('unterminated registry array literal in ' + REGISTRY_REL);

	const entries = [];
	for (const argText of collectRows(text.slice(open + 1, close))) {
		const args = splitTop(argText, ',').map(a => a.trim());
		if (args.length !== FIELDS.length) {
			throw new Error('registry row has ' + args.length + ' arguments, expected ' + FIELDS.length
				+ ' (' + FIELDS.join(', ') + ') - update FIELDS or the row, do not guess');
		}
		const e = {};
		FIELDS.forEach((f, i) => { e[f] = evalArg(args[i], consts, 'registry row ' + (entries.length + 1)); });
		e.id = String(e.id);
		e.aliases = (e.aliases === null || e.aliases === '' ? [] : String(e.aliases).split('|'));
		e.duplicates = e.duplicates || [];
		e.strings = [e.id].concat(e.aliases);
		e.isOuter = e.id === consts.OuterId;
		e.declaredKnown = Number.isFinite(e.declaredMin) && Number.isFinite(e.declaredMax) && e.memberCount >= 0;
		e.domainKnown = e.underlying !== consts.UNKNOWN && e.memberCount >= 0;
		entries.push(e);
	}
	return { consts, entries };
}

// ---------------------------------------------------------------- registry view

let cache = null;
function load() {
	if (!cache) cache = parse(readSource());
	return cache;
}

function entries() { return load().entries; }
function all() { return load().entries.slice(); }
function resolve(ns) {
	if (ns === undefined || ns === null || ns === '') return null;
	return load().entries.find(e => e.strings.indexOf(String(ns)) >= 0) || null;
}
function isRegistered(ns) { return resolve(ns) !== null; }
function sameScope(a, b) { const ea = resolve(a), eb = resolve(b); return !!ea && !!eb && ea.id === eb.id; }
function outer() { return load().entries.find(e => e.isOuter); }
function requireOuter() {
	const o = outer();
	if (!o) throw new Error('no outer client namespace row in ' + REGISTRY_REL);
	return o;
}

// ---------------------------------------------------------------- name classification

// The compatibility rule the Increment 8 tools have used since they were written: "a CSV name that
// reads like a Room surface says nothing about the outer protocol". evidence_classify.js spelled it
// `^(eRoom_|RM_|RMProtocol|eRoomAgentProtocol)`, promotion_review.js `^(eRoom_|RM_|eRoomAgentProtocol)`
// - two copies of one idea that could drift. The union is kept here, because it is the wider of the
// two and the extra `RMProtocol` alternative matches zero names in any corpus the tools read
// (0 occurrences in tools/trgame_client_opcodes.tsv and csv/trgame_unpacked_opcode.csv), so unifying
// changes no verdict.
//
// It is retained as a NAME-SHAPE rule on purpose. The registry can classify names by declared
// membership instead, and `--check` compares the two over the whole review corpus; membership flips
// 18 names and cannot classify 1448 of them, which would change unrelated review semantics, so the
// prefix rule stays and the exact difference is what `--check` prints. `check()` still verifies that
// every alternative corresponds to a registered namespace, so the rule cannot drift from the rows.
const LEGACY_INNER_NAMESPACE = /^(eRoom_|RM_|RMProtocol|eRoomAgentProtocol)/;

function patterns(entry) {
	if (!entry || entry.namePattern === load().consts.UNKNOWN) return [];
	return String(entry.namePattern).split('|');
}
function matchesAny(name, list) {
	const s = String(name === undefined || name === null ? '' : name);
	return list.some(p => new RegExp(p).test(s));
}
// Registry-derived classification: which namespaces declare a name shaped like one of their members.
// Returns several entries whenever patterns overlap - the overlap is a finding, not noise.
function declaringEntries(name) {
	return entries().filter(e => matchesAny(name, patterns(e)));
}
function classifyName(name) {
	const o = outer();
	const declared = declaringEntries(name);
	const outerHit = declared.some(e => e.isOuter);
	const innerHit = declared.filter(e => !e.isOuter);
	return {
		name,
		legacyInner: LEGACY_INNER_NAMESPACE.test(String(name || '')),
		registryDeclared: declared.map(e => e.id),
		// unambiguously inner: some non-outer namespace declares the shape and the outer one does not
		registryInner: innerHit.length > 0 && !outerHit,
		ambiguous: outerHit && innerHit.length > 0,
		undeclared: declared.length === 0,
	};
}

// ---------------------------------------------------------------- declarations behind the registry

// "Opcodes.cs:9" -> "Opcodes.cs"; the UNKNOWN marker and a compiled-only artifact -> null.
function sourcePath(ref) {
	const s = String(ref === undefined || ref === null ? '' : ref).split('\\').join('/').trim();
	if (!s || s === load().consts.UNKNOWN) return null;
	return s.replace(/:\d+$/, '');
}
// Declaration files this workspace can actually read. A namespace shipped only as a binary
// (packages/NetMsg.dll) has none, and the tool says so instead of pretending to know its members.
function declarationFiles(entry) {
	const out = [];
	for (const ref of [entry.source].concat(entry.duplicates)) {
		const p = sourcePath(ref);
		if (!p || /^packages\//.test(p)) continue;
		if (!fs.existsSync(path.resolve(ROOT, p))) continue;
		if (out.indexOf(p) < 0) out.push(p);
	}
	return out;
}

const UNDERLYING = { byte: 'System.Byte', sbyte: 'System.SByte', short: 'System.Int16', ushort: 'System.UInt16', int: 'System.Int32', uint: 'System.UInt32', long: 'System.Int64', ulong: 'System.UInt64' };

// Every `enum X : T { ... }` block in one file, keyed by the type name. File-level scanning is not
// enough: eCommunityAgentOpcode.cs declares a second enum right below it, and counting both would
// make the registry's member count wrong.
function enumBlocks(text) {
	const out = new Map();
	for (const m of text.matchAll(/\benum\s+([A-Za-z_]\w*)\s*(?::\s*([A-Za-z_][\w.]*))?\s*\{/g)) {
		const open = m.index + m[0].length - 1;
		let depth = 0, close = -1, inStr = null;
		for (let i = open; i < text.length; i++) {
			const c = text[i];
			if (inStr) { if (c === '\\') i++; else if (c === inStr) inStr = null; continue; }
			if (c === '"' || c === '\'') { inStr = c; continue; }
			if (c === '{') depth++;
			else if (c === '}') { depth--; if (depth === 0) { close = i; break; } }
		}
		if (close < 0) continue;
		const body = text.slice(open + 1, close);
		const byName = new Map();
		const values = [];
		for (const e of body.matchAll(/^\s*([A-Za-z_]\w*)\s*=\s*(-?\d+)\s*[,;]?\s*$/gm)) {
			if (!byName.has(e[1])) { byName.set(e[1], Number(e[2])); values.push(Number(e[2])); }
		}
		out.set(m[1], {
			type: m[1],
			underlying: m[2] ? (UNDERLYING[m[2]] || m[2]) : 'System.Int32',
			flags: /\[Flags\]/.test(text.slice(Math.max(0, m.index - 200), m.index)),
			byName, count: byName.size,
			min: values.length ? Math.min.apply(null, values) : Number.NaN,
			max: values.length ? Math.max.apply(null, values) : Number.NaN,
		});
	}
	return out;
}

// The declared type a registry identity points at: last dotted segment, minus the marker the
// deliberately-unknown row carries.
function declaredTypeName(id) {
	const s = String(id);
	return s.slice(s.lastIndexOf('.') + 1);
}

const memberCache = new Map();
// What the declaration files literally declare. `primary` is the enum the registry names as the
// declaration (that is the count/range/underlying type the row claims); `names` is the union over
// every copy of the same namespace, which is what membership classification needs.
function members(entry) {
	if (memberCache.has(entry.id)) return memberCache.get(entry.id);
	const files = declarationFiles(entry);
	if (!files.length) { memberCache.set(entry.id, null); return null; }
	const typeName = declaredTypeName(entry.id);
	const parseOne = (f) => {
		const blocks = enumBlocks(fs.readFileSync(path.resolve(ROOT, f), 'utf8'));
		return blocks.get(typeName) || { type: typeName, underlying: null, flags: false, byName: new Map(), count: 0, min: Number.NaN, max: Number.NaN, absent: true };
	};
	const primary = parseOne(files[0]);
	const names = new Set();
	const perFile = [];
	for (const f of files) {
		const p = f === files[0] ? primary : parseOne(f);
		perFile.push({ file: f, count: p.count, min: p.min, max: p.max, absent: !!p.absent });
		for (const n of p.byName.keys()) names.add(n);
	}
	const res = { primary, primaryFile: files[0], typeName, names, files, perFile };
	memberCache.set(entry.id, res);
	return res;
}

// Registry-derived classification by DECLARED MEMBERSHIP rather than by name shape: the registry
// says which file declares a namespace, so membership is a fact and not a guess about a prefix.
function membershipClassify(name) {
	const o = outer();
	const declaredIn = entries().filter(e => { const m = members(e); return m && m.names.has(name); });
	if (declaredIn.some(e => e.isOuter)) return { verdict: 'outer', declared_in: declaredIn.map(e => e.id) };
	if (declaredIn.length) return { verdict: 'inner', declared_in: declaredIn.map(e => e.id) };
	const shapeOnly = entries().filter(e => !declarationFiles(e).length && patterns(e).some(p => new RegExp(p).test(name)));
	if (shapeOnly.length) return { verdict: 'unknown', declared_in: [], shape_may_belong_to: shapeOnly.map(e => e.id) };
	return { verdict: 'unknown', declared_in: [], shape_may_belong_to: [] };
}

// ---------------------------------------------------------------- digest + checks

function digestRows() {
	// long.MinValue/MaxValue arrive from the source as infinities; the digest spells them the way the
	// compiled registry holds them, so the C# suite can compare the two row by row.
	const num = v => (v === Number.NEGATIVE_INFINITY ? '-9223372036854775808'
		: v === Number.POSITIVE_INFINITY ? '9223372036854775807' : String(v));
	return entries().map(e => ({
		scope: e.id,
		aliases: e.aliases.join('|'),
		owner: e.owner,
		transport: e.transport,
		underlying: e.underlying,
		representable: num(e.repMin) + '..' + num(e.repMax),
		declared: e.declaredKnown ? e.declaredMin + '..' + e.declaredMax : 'UNKNOWN',
		members: String(e.memberCount),
		ceiling: String(e.ceiling),
		write_max: String(e.writeMax),
		name_pattern: e.namePattern,
		domain_known: e.domainKnown ? 'yes' : 'no',
		is_outer: e.isOuter ? 'yes' : 'no',
		source: e.source,
		duplicates: e.duplicates.join('|'),
	}));
}

function check() {
	const es = entries();
	const problems = [];
	const seenString = new Map();
	for (const e of es) {
		if (!e.id) problems.push('row with no identity');
		for (const s of e.strings) {
			if (seenString.has(s) && seenString.get(s) !== e.id) {
				problems.push('namespace string "' + s + '" binds to ' + seenString.get(s) + ' and ' + e.id);
			}
			seenString.set(s, e.id);
		}
		if (!e.source || !e.evidenceRef) problems.push(e.id + ': missing source or evidence reference');
		// A registered source must be findable: repo-relative file, or an explicit binary/UNKNOWN marker.
		const sp = sourcePath(e.source);
		if (e.source !== load().consts.UNKNOWN && sp === null) problems.push(e.id + ': unreadable source reference "' + e.source + '"');
		else if (sp && !/^packages\//.test(sp) && !fs.existsSync(path.resolve(ROOT, sp))) {
			problems.push(e.id + ': declared source does not exist: ' + sp);
		}
		for (const dup of e.duplicates) {
			const dp = sourcePath(dup);
			if (dp && !fs.existsSync(path.resolve(ROOT, dp))) problems.push(e.id + ': duplicate declaration missing: ' + dp);
		}
		// The numeric facts have to be what the declaration actually holds, or the domain validator
		// would be enforcing numbers nobody declared.
		const m = members(e);
		if (m) {
			if (m.primary.absent) {
				problems.push(e.id + ': no enum named "' + m.typeName + '" in ' + m.primaryFile + ' - the registry points at a declaration that is not there');
			} else {
				if (e.memberCount !== m.primary.count) {
					problems.push(e.id + ': memberCount says ' + e.memberCount + ' (from ' + m.primaryFile + '), declaration holds ' + m.primary.count);
				}
				if (e.declaredKnown && (e.declaredMin !== m.primary.min || e.declaredMax !== m.primary.max)) {
					problems.push(e.id + ': declared range says ' + e.declaredMin + '..' + e.declaredMax
						+ ', declaration holds ' + m.primary.min + '..' + m.primary.max);
				}
				if (m.primary.underlying && e.underlying !== m.primary.underlying) {
					problems.push(e.id + ': underlying type says ' + e.underlying + ', declaration says ' + m.primary.underlying);
				}
				const firstName = [...m.primary.byName.keys()][0];
				if (firstName !== undefined && !patterns(e).some(p => new RegExp(p).test(firstName))) {
					problems.push(e.id + ': name pattern "' + e.namePattern + '" does not match its own declared member ' + firstName);
				}
			}
		}
	}
	// Every legacy prefix must still be a real declared member shape somewhere in the registry, so
	// the compatibility rule cannot drift away from the rows it claims to summarise.
	const o = outer();
	const legacyAlts = String(LEGACY_INNER_NAMESPACE.source).replace(/^\^?\(/, '').replace(/\)$/, '').split('|');
	for (const alt of legacyAlts) {
		const probe = alt + '_PROBE';
		const byPattern = declaringEntries(probe).filter(e => !e.isOuter);
		// RMProtocol is spelled as a TYPE name in the rule, not as a member prefix; that name is only
		// legitimate because a namespace with exactly that declared type exists.
		const byTypeName = entries().filter(e => !e.isOuter && declaredTypeName(e.id) === alt);
		if (!byPattern.length && !byTypeName.length) {
			problems.push('legacy inner prefix "' + alt + '" corresponds to no registered non-outer namespace '
				+ '(no member-name pattern and no declared type of that name)');
		}
	}
	// The pattern that also carries the outer namespace must not be reachable from the legacy rule,
	// otherwise "inner" and "outer" would be decided by the same string - which is exactly the
	// eRoom_ overlap the 9C report records, so it is a reported difference, never a silent one.
	if (!o) problems.push('the outer client namespace is missing from ' + REGISTRY_REL);
	else if (!patterns(o).length) problems.push('outer namespace ' + o.id + ' declares no member-name pattern');
	return { problems, entries: es, outer: o };
}

function differenceReport(names) {
	const rows = names.map(n => ({ name: n, legacy_inner: LEGACY_INNER_NAMESPACE.test(String(n || '')), membership: membershipClassify(n) }));
	const call = r => (r.membership.verdict === 'inner' ? true : r.membership.verdict === 'outer' ? false : null);
	return {
		corpus: rows.length,
		agree_inner: rows.filter(r => call(r) === true && r.legacy_inner).length,
		agree_outer: rows.filter(r => call(r) === false && !r.legacy_inner).length,
		only_legacy: rows.filter(r => r.legacy_inner && call(r) === false),
		only_registry: rows.filter(r => !r.legacy_inner && call(r) === true),
		undecidable: rows.filter(r => call(r) === null),
	};
}

// The name sets the review actually classifies: the client CSV table, every manifest entry name and
// every register name. Classification is only meaningful against what the tools really test.
function corpora() {
	const out = {};
	const csvText = readFile(path.join('tools', 'trgame_client_opcodes.tsv'));
	out.csv_names = csvText ? [...new Set(csvText.split(/\r?\n/).slice(1).map(l => l.split('\t')[1]).filter(Boolean))] : [];
	const man = readFile(path.join('AgentServer', 'AgentServer.Structuring.Opcode', 'R187237OpcodeTable.cs'));
	out.manifest_names = man ? [...new Set([...man.matchAll(/new Entry\("([^"]+)"/g)].map(m => m[1]))] : [];
	const reg = readFile(path.join('AgentServer', 'AgentServer.Structuring.Opcode', 'LoginPathRegister.cs'));
	// The register's own name field, same shape promotion_review.js parses; quoted evidence strings
	// are not opcode names and must not enter the corpus.
	out.register_names = reg ? [...new Set([...reg.matchAll(/(?:Rx|Tx)\(\s*\d+\s*,\s*\d+\s*,\s*"([^"]+)"/g)]
		.map(m => m[1].split('=>')[0].trim()))] : [];
	out.union = [...new Set([].concat(out.csv_names, out.manifest_names, out.register_names))];
	return out;
}

function readFile(rel) {
	const f = path.resolve(ROOT, rel);
	return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
}

function corpusFromCwd() { return corpora().csv_names; }

function main() {
	const emitAt = process.argv.indexOf('--emit');
	const wantCheck = process.argv.indexOf('--check') >= 0;
	const res = check();
	const es = res.entries;
	console.log('namespace registry parsed from ' + REGISTRY_REL.replace(/\\/g, '/'));
	console.log('rows: ' + es.length + '   outer: ' + (res.outer ? res.outer.id : 'MISSING'));
	for (const e of es) {
		console.log('- ' + e.id + ' [' + e.aliases.join(',') + '] owner=' + e.owner
			+ ' transport=' + e.transport + ' underlying=' + e.underlying
			+ ' declared=' + (e.declaredKnown ? e.declaredMin + '..' + e.declaredMax + ' (' + e.memberCount + ')' : 'UNKNOWN')
			+ ' ceiling=' + e.ceiling + ' write_max=' + e.writeMax + ' domain=' + (e.domainKnown ? 'known' : 'UNKNOWN'));
	}
	if (wantCheck || res.problems.length) {
		for (const p of res.problems) console.log('PROBLEM ' + p);
		console.log(res.problems.length ? 'check: FAIL' : 'check: OK (identities unique, aliases bound once, legacy prefixes declared)');
	}
	const corp = corpora();
	const diff = differenceReport(corp.union);
	const shape = rows => [...new Set(rows.map(r => String(r.name).replace(/_.*/, '_')))].sort();
	console.log('inner-name classification over ' + diff.corpus + ' review-corpus names (union of csv '
		+ corp.csv_names.length + ' + manifest ' + corp.manifest_names.length
		+ ' + register ' + corp.register_names.length + '):');
	console.log('  agree inner=' + diff.agree_inner + ' agree outer=' + diff.agree_outer
		+ ' | legacy-only=' + diff.only_legacy.length + ' registry-only=' + diff.only_registry.length
		+ ' | undecidable-by-membership=' + diff.undecidable.length);
	if (diff.only_legacy.length) console.log('  legacy says inner, declaration says outer: ' + shape(diff.only_legacy).join(', ')
		+ ' [' + diff.only_legacy.slice(0, 8).map(r => r.name).join(', ') + (diff.only_legacy.length > 8 ? ' ...' : '') + ']');
	if (diff.only_registry.length) console.log('  declaration says inner, legacy says outer: ' + shape(diff.only_registry).join(', ')
		+ ' [' + diff.only_registry.slice(0, 8).map(r => r.name).join(', ') + (diff.only_registry.length > 8 ? ' ...' : '') + ']');
	if (diff.undecidable.length) {
		const inner = diff.undecidable.filter(r => r.legacy_inner);
		console.log('  undecidable by membership (no readable declaration): ' + diff.undecidable.length
			+ ', of which legacy-inner ' + inner.length + ' -> ' + shape(diff.undecidable).join(', '));
	}
	if (emitAt >= 0 && process.argv[emitAt + 1]) {
		const out = path.resolve(ROOT, process.argv[emitAt + 1]);
		fs.mkdirSync(path.dirname(out), { recursive: true });
		// duplicates stays off the end: it is empty for most rows, and a trailing empty TSV field is
		// trailing whitespace (git diff --check flags it on every regeneration). source is always populated.
		const cols = ['scope', 'aliases', 'owner', 'transport', 'underlying', 'representable', 'declared',
			'members', 'ceiling', 'write_max', 'name_pattern', 'domain_known', 'is_outer', 'duplicates', 'source'];
		fs.writeFileSync(out, [cols.join('\t'), ...digestRows().map(r => cols.map(c => r[c]).join('\t'))].join('\r\n') + '\r\n', 'utf8');
		console.log('digest            : ' + path.relative(ROOT, out).replace(/\\/g, '/'));
	}
	if (res.problems.length) process.exitCode = 1;
}

module.exports = {
	REGISTRY_REL, FIELDS, LEGACY_INNER_NAMESPACE,
	parse, load, all, entries, resolve, isRegistered, sameScope, outer, requireOuter,
	consts: () => load().consts,
	patterns, declaringEntries, classifyName, membershipClassify, members, declarationFiles, sourcePath,
	declaredTypeName, enumBlocks,
	corpora, differenceReport, digestRows, check,
	corpusFromCwd, splitTop, evalArg,
};

if (require.main === module) main();
