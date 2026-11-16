// Task 14 — replay BroadTestMappingSet.Build() offline and answer one question about a named manifest
// pair: is it in the broad test table, or did the chain guard drop it, and for what reason.
//
// Why this exists: the broad table keeps the largest set the shipped resolvers' chain guard accepts, so
// whether a system's pair reaches the wire depends on manifest declaration order and on the demand
// seeding, not on the system itself. Reading that out of the C# by eye is how a pair gets activated
// twice or a rival gets displaced without anyone noticing. Task 14.1 used this to prove that the bag pair
// 810->80 was dropped by the eServer_PIERO_OLYMPIC_GET_TOTAL_GROWTHPOINT_REQ row (raw 685 -> logical 810),
// whose own key 685 carries 0 rows in the retained register — its emitted number 810 is the bag request's
// inbound wire, not a Piero packet. Each later priority uses it the same way for its own pair before
// anything is written into BroadTestMappingSet.
//
// It is an instrument, not an authority: everything it reads is shipped source — the manifest rows, the
// authorized pairs and the demand pairs — and the acceptance suite
// (tools/run_task14_1_acceptance.sh) is what pins the real populations. If the two disagree, the C# wins
// and this file is out of date.
//
// It is also the only JS replay of that walk, so anything else that needs to know which pairs the broad
// table holds requires this file instead of re-implementing the guard (tools/tests/increment8_regression.js
// case 12 does exactly that, and pins the kept/excluded populations below to the numbers the compiled
// table is asserted to hold).
//
// Usage: node tools/explain_broad_mapping_walk.js                      (the bag-path pairs)
//        node tools/explain_broad_mapping_walk.js eServer_SHOP_REQ ...  (any manifest names)
//        node tools/explain_broad_mapping_walk.js --displaced           (what the demand seeding cost)
//        node tools/explain_broad_mapping_walk.js --candidate RX:1192:1122,TX:1122:1192
//                       (what a pair that is NOT YET demanded would cost, before anything is written into the table)
const fs = require('fs');
const path = require('path');

const MANIFEST = path.join(__dirname, '..', 'AgentServer', 'AgentServer.Structuring.Opcode', 'R187237OpcodeTable.cs');
const BROAD = path.join(__dirname, '..', 'AgentServer', 'AgentServer.Structuring.Opcode', 'BroadTestMappingSet.cs');

const src = fs.readFileSync(MANIFEST, 'utf8');
const all = [];
const re = /new Entry\("([^"]+)",\s*(\d+),\s*(\d+)\)/g;
let m;
while ((m = re.exec(src))) all.push({ name: m[1], raw: Number(m[2]), logical: Number(m[3]) });

// One seeded list, read off its own field declaration. Anchoring on the declaration instead of the
// bare name matters: both names also appear in comments and in Build's own ternary, and a segment that
// starts at the wrong one of those silently returns the other direction's pairs.
function declarationList(text, name) {
  const re = new RegExp('static\\s+readonly\\s+IReadOnlyList<KeyValuePair<ushort,\\s*ushort>>\\s+' + name
    + '\\s*=\\s*new\\s+List<KeyValuePair<ushort,\\s*ushort>>[\\s\\S]*?\\.AsReadOnly\\(\\);');
  const hit = re.exec(text);
  if (!hit) throw new Error('declaration not found: ' + name);
  const out = [];
  const r2 = /KeyValuePair<ushort, ushort>\((\d+),\s*(\d+)\)/g;
  let mm;
  while ((mm = r2.exec(hit[0]))) out.push([Number(mm[1]), Number(mm[2])]);
  if (!out.length) throw new Error('no pairs parsed from ' + name);
  return out;
}

const appRx = declarationList(src, 'ApprovedRxEntries');
const appTx = declarationList(src, 'ApprovedTxEntries');
const broadSrc = fs.readFileSync(BROAD, 'utf8');
const demandRx = declarationList(broadSrc, 'DemandedRxPairs');
const demandTx = declarationList(broadSrc, 'DemandedTxPairs');

// Cross-check each demanded pair against the manifest row it claims to be, in that direction's own
// orientation — the claim BroadTestMappingSet's comments make, and the one that matters here, because a
// segment that started at the wrong declaration would otherwise borrow the other direction's pair and
// replay a walk the shipped code does not run. The authorized pairs get no such check: an owner approval
// is a decision, not a manifest projection, and RX 858->653 (R187237OpcodeTable.cs:770) is one of the
// five that no row of All declares.
function assertManifestRows(pairs, rx, label) {
  for (const [key, value] of pairs) {
    const row = all.find(e => rx ? (e.raw === key && e.logical === value) : (e.logical === key && e.raw === value));
    if (!row) throw new Error(label + ' pair ' + key + '->' + value + ' is not a manifest row in the ' + label + ' orientation');
  }
}
assertManifestRows(demandRx, true, 'DemandedRxPairs');
assertManifestRows(demandTx, false, 'DemandedTxPairs');

// The same walk the C# runs: authorized pairs first, then the pairs the client is captured demanding,
// then the manifest in declaration order, keeping a row only when neither its key nor its value
// collides with what is already kept.
function walkWith(rx, entries, app, dem, extra) {
  const kept = new Map(), outputs = new Set();
  const seed = (arr) => { for (const [k, v] of arr) { if (kept.has(k) || outputs.has(k) || kept.has(v)) continue; kept.set(k, v); outputs.add(v); } };
  seed(app);
  if (dem !== false) seed(dem);
  // A candidate pair seeds exactly like a demand does, because that is what it is asking to become: the
  // question this mode answers is what the walk would look like after the shipped table gained it.
  if (extra && extra.length) seed(extra);
  const authInputs = new Set(kept.keys());
  const drops = new Map(), reasons = [];
  for (const e of entries) {
    if (e.raw === e.logical) continue;
    const key = rx ? e.raw : e.logical;
    const val = rx ? e.logical : e.raw;
    let reason = null;
    if (kept.has(key)) reason = 'duplicate-key';
    else if (outputs.has(key)) reason = 'input-is-kept-output(chain)';
    else if (kept.has(val)) reason = 'output-is-kept-input(chain)';
    if (reason !== null) {
      if (!drops.has(key)) drops.set(key, reason);
      reasons.push({ key, name: e.name, reason, counted: !authInputs.has(key) });
      continue;
    }
    kept.set(key, val); outputs.add(val);
  }
  let dup = 0, chain = 0, counted = 0;
  for (const r of reasons) { if (r.reason === 'duplicate-key') dup++; else chain++; if (r.counted) counted++; }
  const nonIdentity = entries.filter(e => e.raw !== e.logical);
  return { kept, drops, reasons, excluded: counted, dup, chain, nonIdentity };
}

// entries/app/dem are the shipped populations by default; a caller that wants to ask what the table would look
// like after a source change passes patched copies, so the rules themselves stay in one place.
function build(rx, withDemands, extra) {
  return walkWith(rx, all, rx ? appRx : appTx, withDemands === false ? false : (rx ? demandRx : demandTx), extra);
}

const rx = build(true), tx = build(false);

function report() {
	console.log(`manifest rows=${all.length} nonIdentity=${rx.nonIdentity.length}`);
	console.log(`RX kept=${rx.kept.size} excluded=${rx.excluded} (dupKey=${rx.dup} chain=${rx.chain}) demanded-seeded=${demandRx.length}`);
	console.log(`TX kept=${tx.kept.size} excluded=${tx.excluded} (dupKey=${tx.dup} chain=${tx.chain}) demanded-seeded=${demandTx.length}`);

	const byName = {};
	for (const e of all) byName[e.name] = e;

	if (process.argv.includes('--displaced')) {
		// What the demand seeding cost, stated in names — measured, not asserted. The same walk is replayed with
		// the demands removed, and per demanded number only the manifest rows whose kept-state *differs* between
		// the two walks are reported. A row that was already dropped before any seeding is not a cost of the
		// demand, and a row the seeding let in is a gain; reading only the seeded walk cannot tell those apart
		// from a displacement, which is how this mode first came to report `cost=0` for a demand that had in
		// fact taken the number.
		for (const [dir, set] of [['RX', rx], ['TX', tx]]) {
			const base = build(dir === 'RX', false);
			const kv = e => [dir === 'RX' ? e.raw : e.logical, dir === 'RX' ? e.logical : e.raw];
			for (const p of (dir === 'RX' ? demandRx : demandTx)) {
				const touched = set.nonIdentity.filter(e => {
					const [k, v] = kv(e);
					return (k === p[0] || v === p[0] || k === p[1] || v === p[1]) && !(k === p[0] && v === p[1]) && base.kept.has(k) !== set.kept.has(k);
				});
				const lines = touched.map(e => {
					const [k, v] = kv(e);
					return e.name + '(' + k + '->' + v + (base.kept.has(k) ? ' LOST:' + (set.drops.get(k) || 'dropped') : ' GAINED') + ')';
				});
				console.log(`${dir} demand ${p[0]}->${p[1]}: kept=${set.kept.has(p[0])} cost=${lines.length} ${lines.join(' | ')}`);
			}
		}
		return;
	}

	const candArg = process.argv.map((a, i) => (a === '--candidate' || a === '--candidates') ? process.argv[i + 1] : null)
		.filter(Boolean).join(',').split(',').map(s => s.trim()).filter(Boolean);
	if (candArg.length) {
		// Measure a pair that is NOT in the shipped table yet, exactly the way --displaced measured the
		// nine that are: replay the walk with the candidate seeded, then report only the manifest rows
		// whose kept-state differs. Populations are printed on both sides so a "cost of zero" cannot be
		// read as a free win when it is really the candidate being refused.
		const byKey = new Map();
		for (const spec of candArg) {
			const m = /^(RX|TX):(\d+):(\d+)$/i.exec(spec);
			if (!m) { console.log(`CANDIDATE ${spec}: MALFORMED (expected RX:key:value or TX:key:value)`); continue; }
			const dir = m[1].toUpperCase();
			const key = Number(m[2]), val = Number(m[3]);
			const row = all.find(e => dir === 'RX' ? (e.raw === key && e.logical === val) : (e.logical === key && e.raw === val));
			if (!row) { console.log(`CANDIDATE ${dir} ${key}->${val}: NOT A MANIFEST ROW in the ${dir} orientation — refused, nothing measured`); continue; }
			byKey.set(dir, Object.assign(byKey.get(dir) || { pairs: [], rows: [] }, {}));
			byKey.get(dir).pairs.push([key, val]);
			byKey.get(dir).rows.push(row.name);
		}
		for (const [dir, c] of byKey) {
			const base = dir === 'RX' ? rx : tx;
			const after = build(dir === 'RX', true, c.pairs);
			const kv = e => [dir === 'RX' ? e.raw : e.logical, dir === 'RX' ? e.logical : e.raw];
			const numbers = new Set();
			for (const [k, v] of c.pairs) { numbers.add(k); numbers.add(v); }
			const touched = after.nonIdentity.filter(e => {
				const [k, v] = kv(e);
				return (numbers.has(k) || numbers.has(v)) && !(numbers.has(k) && numbers.has(v))
					&& base.kept.has(k) !== after.kept.has(k);
			});
			console.log(`CANDIDATE ${dir} ${c.pairs.map(p => p[0] + '->' + p[1]).join(', ')} (${c.rows.join(', ')})`);
			for (const [k, v] of c.pairs) {
				console.log(`  today : ${dir} ${k} ${base.kept.has(k) ? 'already kept->' + base.kept.get(k) : (base.drops.get(k) ? 'DROPPED(' + base.drops.get(k) + ')' : 'no-row')} (would emit ${v})`);
				console.log(`  seeded: ${dir} ${k} ${after.kept.has(k) ? 'kept->' + after.kept.get(k) : (after.drops.get(k) ? 'STILL DROPPED(' + after.drops.get(k) + ')' : 'no-row')}`);
			}
			console.log(`  populations kept=${base.kept.size}->${after.kept.size} excluded=${base.excluded}->${after.excluded} (dupKey=${after.dup} chain=${after.chain})`);
			console.log(`  cost: ${touched.length} manifest row(s) change kept-state`);
			for (const e of touched) {
				const [k, v] = kv(e);
				console.log(`    ${base.kept.has(k) ? 'LOST ' : 'GAINED'}${dir} ${e.name}(${k}->${v}${base.kept.has(k) ? ' now ' + (after.drops.get(k) || 'dropped') : ''})`);
			}
		}
		return;
	}

	const probe = process.argv.slice(2).filter(a => !a.startsWith('--'));
	const names = probe.length ? probe : ['eServer_GET_AVATAR_ITEMS_REQ', 'eServer_GET_AVATAR_ITEMS_ACK',
		'eServer_GET_ACTIVE_FUNC_ITEM_REQ', 'eServer_GET_ACTIVE_FUNC_ITEM_ACK', 'eServer_GET_AVATAR_ITEM_LIST_REQ',
		'eServer_GET_ACTIVE_FUNC_ITEM_LIST_REQ', 'eServer_GET_ACTIVE_FUNC_ITEM_IN_POSITION_REQ',
		'eServer_GET_AVATAR_ITEM_ONE_REQ', 'eServer_GET_AVATAR_REQ'];
	for (const n of names) {
		const e = byName[n];
		if (!e) { console.log(`${n}: NOT IN MANIFEST`); continue; }
		const rxk = rx.kept.has(e.raw) ? `kept->${rx.kept.get(e.raw)}` : (rx.drops.has(e.raw) ? `DROPPED(${rx.drops.get(e.raw)})` : 'no-row');
		const txk = tx.kept.has(e.logical) ? `kept->${tx.kept.get(e.logical)}` : (tx.drops.has(e.logical) ? `DROPPED(${tx.drops.get(e.logical)})` : 'no-row');
		console.log(`${n}: raw=${e.raw} logical=${e.logical}${e.raw === e.logical ? ' IDENTITY' : ''} | RX ${e.raw} ${rxk} | TX ${e.logical} ${txk}`);
	}
}

if (require.main === module) report();

module.exports = {
	entries: all, appRx, appTx, demandRx, demandTx,
	rxKept: rx.kept, txKept: tx.kept,
	rxExcluded: rx.excluded, txExcluded: tx.excluded,
	rxDrops: rx.drops, txDrops: tx.drops,
	build, walkWith,
};
