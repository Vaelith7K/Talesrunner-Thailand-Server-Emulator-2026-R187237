'use strict';
/*
 * Task 14.6  -  live-findings stabilization census.
 *
 * The owner tested five things on 2026-11-15 and reported four that are still broken: the shop buys past its
 * monthly limit and shows 0/3, unequipped gear reappears after a Private Room round trip, some gear cannot be
 * used at all, and newly received gear arrives with its durability already gone. None of those four is a routing
 * defect any more, and this census is the instrument that says so with numbers instead of argument: it measures,
 * over the corpus named in its own header, (a) whether every demand the shipped table carries is now observable on the
 * wire, (b) what the retained packet bodies actually contain, and (c) what the only database artifact in this
 * workspace  -  the retained starter dump, read as text  -  can and cannot answer about limits, expiry and equipment
 * state.
 *
 * Why the bodies matter: the deployed settings enable full-body capture (ProtocolCaptureFullBody=true,
 * ProtocolCaptureMaxBytes=65536), so the dump's `hex` column now carries whole frames. That converts two questions
 * that used to be UNKNOWN into measurements. The shop purchase body is decoded here with the field offsets taken
 * from the handler that parses it (AgentServer.Packet/ShopHandle.cs:26-39), not from a guess, and what it says  - 
 * shopKind 4020 in 54 frames and 4012 in one  -  separates renewal-shop observations from the other flow.
 * The monthly-limit finding concerns the 4020 branch; the 4012 frame must not be counted as that branch.
 *
 * The same bodies also answer a question the source alone cannot: whether the limit ever actually rejects. Section
 * D2 pairs each purchase request with the reply the server sent on the same connection and names the result field
 * with the enum the handler writes, so "the enforcement path works but no limit row applies" and "the enforcement
 * path never runs" are separable measurements rather than opinions. Section D4 does the equivalent for the
 * equip/unequip finding: it names the item numbers the owner actually toggled, so per-item usability claims can be
 * checked against a number instead of against the report text.
 *
 * What this tool deliberately does NOT do: it never opens a database connection, never runs the server or the
 * client, never sends a packet, never writes to the capture directory, and never prints an ip, an account field
 * or the register's `redacted` column. It also does not propose a mapping: the Shu candidate pairs are measured
 * through the shipped walk (tools/explain_broad_mapping_walk.js build()) so that the cost of activating them is
 * reported by the same code that would have to obey it, and reported as a cost, not as a recommendation.
 *
 * Rows vs frames: bin/Logs/Agent/opcodes_seen.tsv dedups per (direction, raw, logical, mapping_applied) per
 * connection, so register rows are a connection-count proxy; the dump counts real frames. Both are labelled.
 * The two corpora do NOT behave the same way, and this tool now says so instead of assuming it: the register only
 * grows, but bin/Logs/Agent/protocol_dump.tsv is rotated by the capture writer (protocol_dump.tsv -> .1 -> .2 ->
 * .3 -> .4, oldest dropped) and the Error logs are one file per boot, so a subject rendered yesterday can lose
 * frames or disappear entirely without anyone editing anything. Task 14.8 hit exactly that: the render the
 * artifact carries (generated=2026-11-17T19:45:14Z, registerRows=6,805) measured 20,514 dump frames and the render
 * at 2026-11-17T22:20:31Z measured 50,327 while the D-buy subject set went 36 -> 20 distinct keys, because the
 * session that produced those frames rotated out of the retained files.
 * Every kind is therefore classified below as append-only, rotating or static (ROTATING_KINDS and friends,
 * published in the artifact itself), and tools/check_census_reproduction.js only tolerates a shrunken or missing
 * count for a rotating kind, and only when the # corpus_identity header proves the corpus changed. DW-013 /
 * CAPTURE-1 carries the underlying gap: the bodies do not survive a session.
 *
 * Usage: node tools/gen_task14_live_findings_census.js [registerTsv] [outputTsv]
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const walk = require('./explain_broad_mapping_walk.js');

const ROOT = path.resolve(__dirname, '..');
const REG = path.resolve(process.argv[2] || path.join('bin', 'Logs', 'Agent', 'opcodes_seen.tsv'));
const OUT = path.resolve(process.argv[3] || path.join('reports', 'Task14', 'evidence', 'Task14_live_findings_census.tsv'));
const DUMP_DIR = path.dirname(REG);
const SQL = path.join(ROOT, 'database', 'tr_game_db_starter_20261012', 'tr_game_db_starter_20261012.sql');

function read(p) { return fs.readFileSync(p).toString('latin1').replace(/\r\n/g, '\n'); }
function sha(p) { return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 12); }

const out = [];
const row = (kind, subject, a, b, c, d, e) => out.push([kind, subject, a, b, c, d, e].join('\t'));
const HDR = ['kind', 'subject', 'rows', 'connections', 'first_utc', 'last_utc', 'note'];

/* ---------------------------------------------------------------- register */
const regLines = read(REG).split('\n').filter(Boolean);
const reg = regLines.slice(1).map(l => l.split('\t')).map(c => ({
	dir: c[1], raw: c[2], rawName: c[3], rawEv: c[4], log: c[5], logName: c[6], logEv: c[7],
	map: c[8], len: c[9], ts: c[11], conn: c[12],
}));

function group(pred) {
	const m = new Map();
	for (const r of reg) {
		const k = pred(r); if (k === null) continue;
	 let g = m.get(k); if (!g) { g = { rows: 0, conns: new Set(), first: r.ts, last: r.ts, note: r.rawName + '/' + r.logName + '/' + r.rawEv + '/' + r.logEv }; m.set(k, g); }
		g.rows++; g.conns.add(r.conn);
		if (r.ts < g.first) g.first = r.ts;
		if (r.ts > g.last) g.last = r.ts;
	}
	return m;
}
function emitPair(kind, dir, raw, log, map, label) {
	const key = dir + '|' + raw + '->' + log + '|map=' + map;
	const m = group(r => (r.dir === dir && r.raw === raw && r.log === log && r.map === map) ? key : null);
	const g = m.get(key);
	if (!g) { row(kind, key, '0', '0', '-', '-', (label ? label + ' | ' : '') + 'no register row for this tuple'); return null; }
	row(kind, key, String(g.rows), String(g.conns.size), g.first, g.last, g.note + (label ? ' | ' + label : ''));
	return g;
}

out.push('# corpus\t' + path.basename(REG) + '\tsha256=' + sha(REG) + '\tregisterRows=' + reg.length +
	'\tgenerated=' + new Date().toISOString() + '\tsource=tools/gen_task14_live_findings_census.js');
out.push('# dump\t' + fs.readdirSync(DUMP_DIR).filter(f => f.startsWith('protocol_dump')).sort().join(',') +
	'\tdumpCorpusDirs=' + DUMP_DIR);
out.push(HDR.join('\t'));

/* A  -  every demand the shipped table carries, is it observable on the wire now?
   Derived from BroadTestMappingSet itself (through the same walk the C# uses) so this census cannot drift
   behind the table. RX demands are written raw->logical, TX demands logical->raw, and the register keys every
   row by the number actually on the wire  -  the raw side in both directions  -  so TX lookups swap. */
const DEMAND_LABELS = {
	'RX 810->80': '14.1 bag request',
	'TX 1435->1438': '14.1 bag reply',
	'RX 1967->1955': '14.1 per-item attribute request',
	'RX 1789->142': '14.2 purchase request',
	'TX 971->1913': '14.2 shop reply (couple-claimed wire)',
	'TX 778->1623': '14.2 shop reply (quiz-claimed wire)',
	'TX 171->1937': '14.2 shop reply (room-assist-claimed wire)',
	'TX 1335->1727': '14.2 shop reply (web-page-claimed wire)',
	'TX 197->1731': '14.4 daily check-in reply',
	'TX 1408->716': '14.1 equip/unequip reply (ITEM_ONOFF_ACK)',
	'TX 676->1685': '14.8 cube-open reply (ITEMCUBE_CUBEOPEN_ACK)',
	'TX 221->737': '14.8 fashion bookmark reply (COORDI_KING_BOOKMARK_ACK)',
	'TX 140->1332': '14.8 experience reply (GET_EXP_ACK)',
	'RX 1648->351': '14.8 player-to-player trade request (EXCHANGE_SYSTEM_EXCHANGE_REQ)',
};
for (const [k, v] of walk.demandRx) {
	emitPair('A-demand-RX', 'C->S', String(k), String(v), 'yes', DEMAND_LABELS['RX ' + k + '->' + v] || 'shipped RX demand');
}
for (const [k, v] of walk.demandTx) {
	emitPair('A-demand-TX', 'S->C', String(v), String(k), 'yes', DEMAND_LABELS['TX ' + k + '->' + v] || 'shipped TX demand');
}
/* and the reply numbers the walk already kept, so the shop path is described end to end */
emitPair('A-kept-TX', 'S->C', '157', '656', 'yes');
/* the wardrobe toggle the owner actually used, its agent-side reply, and the wire the reply left on before the demand */
emitPair('A-wardrobe-RX', 'C->S', '118', '1956', 'yes', '14.1 equip/unequip request (ITEM_ONOFF_REQ)');
emitPair('A-wardrobe-TX-unmapped', 'S->C', '1408', '1408', 'no',
	'what the corpus shows instead: the answer leaving on the legacy number, which the CSV names eServer_RAINBOWLEAGUE_DISPOSITION_REWARD_FAILED_ACK (csv/trgame_unpacked_opcode.csv:1399)');

/* B  -  the same numbers before activation: identity rows, which date the demands' effect in time */
for (const [dir, raw, log, label] of [['C->S', '810', '810'], ['C->S', '1967', '1967'], ['C->S', '1789', '1789'],
	['S->C', '197', '197'], ['C->S', '1979', '1979'], ['S->C', '850', '850']]) {
	emitPair('B-identity', dir, raw, log, 'no');
}

/* F  -  Shu subjects, as observed, both name sources side by side */
row('F-note', 'shu-manifest-rows', String(walk.entries.filter(e => e.name === 'eServer_SHU_PROTOCOL').length),
	'-', '-', '-', walk.entries.filter(e => /SHU_PROTOCOL|CHANNEL_INFO_REQ|TALESKNIGHT_REINFORCE_UNIT_REQ/.test(e.name))
		.map(e => e.name + '(' + e.raw + '->' + e.logical + ')').join(','));
const shuRxCost = measure(['RX', 1979, 850]);
const shuTxCost = measure(['TX', 850, 1979]);
row('F-candidate', 'RX 1979->850 eServer_SHU_PROTOCOL', String(shuRxCost.kept ? 1 : 0), '-', '-', '-',
	'seeded-kept=' + shuRxCost.kept + ' cost=' + shuRxCost.lines.join(' | '));
row('F-candidate', 'TX 850->1979 eServer_SHU_PROTOCOL', String(shuTxCost.kept ? 1 : 0), '-', '-', '-',
	'seeded-kept=' + shuTxCost.kept + ' cost=' + shuTxCost.lines.join(' | '));
row('F-today', 'RX 1979 today', String(walk.rxKept.has(1979) ? 1 : 0), '-', '-', '-',
	'drop=' + (walk.rxDrops.get(1979) || 'kept') + ' today TX850drop=' + (walk.txDrops.get(850) || 'kept'));

function measure([dir, key, value]) {
	const rx = dir === 'RX';
	const base = walk.build(rx, true);
	const seeded = walk.build(rx, true, [[key, value]]);
	const kv = e => [rx ? e.raw : e.logical, rx ? e.logical : e.raw];
	const lines = [];
	for (const e of walk.entries) {
		const [k, v] = kv(e);
		if (k !== key && k !== value && v !== key && v !== value) continue;
		if (k === key && v === value) continue;
		if (base.kept.has(k) !== seeded.kept.has(k)) {
			lines.push(e.name + '(' + k + '->' + v + (base.kept.has(k) && !seeded.kept.has(k) ? ' LOST:' + (seeded.drops.get(k) || 'dropped') : ' GAINED') + ')');
		}
	}
	return { kept: seeded.kept.has(key), lines };
}

/* --------------------------------------------------------------- bodies */
const DUMP_COLS = { time: 0, dir: 1, phase: 2, raw: 3, rawName: 4, log: 6, logName: 7, map: 9, scope: 10, len: 11, cap: 12, trunc: 13, ip: 15, inner: 16, hex: 17, ts: 18, conn: 19 };
const dumpFiles = fs.readdirSync(DUMP_DIR).filter(f => /^protocol_dump\.tsv(\.\d+)?$/.test(f)).map(f => path.join(DUMP_DIR, f));
const frames = [];
// What the corpus behind this render actually is, file by file. tools/check_census_reproduction.js compares this
// string between a shipped artifact and a fresh render to decide whether a smaller dump-derived count is
// rotation (true of the writer) or an edited claim (a failure), so it has to name the bytes, not the file list.
const corpusStats = [];
for (const f of dumpFiles) {
	const text = read(f);
	corpusStats.push(path.basename(f) + ':lines=' + text.split('\n').length + ':sha=' + sha(f));
	for (const l of text.split('\n').slice(1)) {
		const c = l.split('\t');
		if (c.length < 18) continue;
		frames.push(c);
	}
}
row('C-note', 'dump-frames-parsed', String(frames.length), '-', '-', '-', 'files=' + dumpFiles.length);

function bodyCensus(rawWanted, label) {
	const m = new Map();
	for (const c of frames) {
		if (c[DUMP_COLS.raw] !== rawWanted) continue;
		const k = c[DUMP_COLS.dir] + '|raw=' + rawWanted + '|log=' + c[DUMP_COLS.log] + '|len=' + c[DUMP_COLS.len] +
			'|cap=' + c[DUMP_COLS.cap] + '|trunc=' + c[DUMP_COLS.trunc];
		m.set(k, (m.get(k) || 0) + 1);
	}
	if (!m.size) { row('C-body', label + ' raw=' + rawWanted, '0', '-', '-', '-', 'no frames retained'); return; }
	for (const [k, v] of [...m.entries()].sort((a, b) => b[1] - a[1])) row('C-body', label, String(v), '-', '-', '-', k);
}
bodyCensus('1789', 'shop-purchase-request');
bodyCensus('157', 'shop-purchase-ack');
bodyCensus('1446', 'shop-user-buy-count-request');
bodyCensus('1681', 'shop-user-buy-count-ack');
bodyCensus('810', 'bag-request');
bodyCensus('1438', 'bag-ack');
bodyCensus('1955', 'per-item-attribute-request');
bodyCensus('1731', 'daily-checkin-ack');
bodyCensus('850', 'shu-push');
bodyCensus('1979', 'shu-request');

/* D  -  decode the purchase bodies exactly the way ShopHandle.Handle_BuyItem reads them */
function le(buf, off) { return buf.readUInt32LE(off); }
function hexToBuf(h) { return Buffer.from(h.trim().split('-').map(x => parseInt(x, 16))); }
const buys = new Map();
for (const c of frames) {
	if (c[DUMP_COLS.raw] !== '1789' || c[DUMP_COLS.dir] !== 'C->S') continue;
	const b = hexToBuf(c[DUMP_COLS.hex]);
	if (b.length < 66) continue;
	const shopKind = b.readInt32LE(2), itemCount = b.readInt32LE(6);
	if (itemCount < 1 || 10 + itemCount * 56 > b.length) continue;
	for (let i = 0; i < itemCount; i++) {
		const o = 10 + i * 56;
		const key = 'kind=' + b.readInt32LE(2) + ' itemDescNum=' + b.readInt32LE(o) + ' sellItemNum=' + b.readInt32LE(o + 52);
		buys.set(key, (buys.get(key) || 0) + 1);
	}
}
row('D-note', 'decoded-purchase-frames', String(frames.filter(c => c[DUMP_COLS.raw] === '1789').length), '-', '-', '-', 'distinct item keys=' + buys.size);
/* every distinct purchase the owner actually made, so the shop-limit ask can name the numbers */
for (const [key, count] of [...buys.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
	row('D-buy', key, String(count), '-', '-', '-', 'decoded at body offset 10+i*56 (record) / +52 (sellItemNum), ShopHandle.cs:30-39');
}

/* D2  -  pair every purchase request with the next shop ACK on the same connection and read the result field.
   The reason codes are named by parsing the enum the handler writes, not by a table typed in here. */
const reasonSrc = read(path.join(ROOT, 'AgentServer', 'AgentServer.Packet', 'eShopFailed_REASON.cs'));
/* member order = enum value; the declaration list has inconsistent casing (eShopfailed_...), so match identifiers */
const reasonMembers = [...reasonSrc.matchAll(/^\t\t([A-Za-z_]\w*)\s*,?$/gm)].map((m, i) => m[1] + '(' + i + ')');
const reasonLabel = code => code === null ? 'no-ACK' : (code === 0 ? 'result=0 (no failure)' : (reasonMembers[code] || 'code' + code));
const ordered = frames.slice().sort((a, b) => a[DUMP_COLS.ts] < b[DUMP_COLS.ts] ? -1 : 1);
const outcomes = new Map();
for (let i = 0; i < ordered.length; i++) {
	const c = ordered[i];
	if (c[DUMP_COLS.raw] !== '1789' || c[DUMP_COLS.dir] !== 'C->S') continue;
	const b = hexToBuf(c[DUMP_COLS.hex]);
	if (b.length < 10) continue;
	const n = b.readInt32LE(6);
	if (n < 1 || 10 + n * 56 > b.length) continue;
	const ack = ordered.slice(i + 1).find(x => x[DUMP_COLS.raw] === '157' && x[DUMP_COLS.dir] === 'S->C' && x[DUMP_COLS.conn] === c[DUMP_COLS.conn]);
	const code = ack ? hexToBuf(ack[DUMP_COLS.hex]).readInt32LE(2) : null;
	for (let j = 0; j < n; j++) {
		const sell = b.readInt32LE(10 + j * 56 + 52);
		const key = 'sellItemNum=' + sell;
		if (!outcomes.has(key)) outcomes.set(key, { tries: 0, codes: new Map(), first: c[DUMP_COLS.ts], last: c[DUMP_COLS.ts] });
		const o = outcomes.get(key);
		o.tries++;
		o.codes.set(code, (o.codes.get(code) || 0) + 1);
		if (c[DUMP_COLS.ts] < o.first) o.first = c[DUMP_COLS.ts];
		if (c[DUMP_COLS.ts] > o.last) o.last = c[DUMP_COLS.ts];
	}
}
row('D2-note', 'purchase-request/shop-ACK pairing', String(outcomes.size), '-', '-', '-',
	'ACK=SHOP_BUY_PRODUCTS_TOGETHER_ACK raw157; result Int32 at body offset 2; enumMembers=' + reasonMembers.length + ' parsed from eShopFailed_REASON.cs');
for (const [key, o] of [...outcomes.entries()].sort((a, b) => b[1].tries - a[1].tries)) {
	const parts = [...o.codes.entries()].sort((a, b) => b[1] - a[1])
		.map(([code, cnt]) => reasonLabel(code) + ' x' + cnt);
	row('D2-outcome', key, String(o.tries), '-', o.first, o.last, parts.join(', '));
}

/* D3  -  what the buy-count list actually carries in each direction */
const bcAck = frames.filter(c => c[DUMP_COLS.raw] === '1681' && c[DUMP_COLS.dir] === 'S->C');
const bcReq = frames.filter(c => c[DUMP_COLS.raw] === '1446' && c[DUMP_COLS.dir] === 'C->S');
const ackShapes = new Map();
for (const c of bcAck) { const b = hexToBuf(c[DUMP_COLS.hex]); ackShapes.set(b.slice(2).toString('hex'), (ackShapes.get(b.slice(2).toString('hex')) || 0) + 1); }
row('D3-buycount', 'ACK payload shapes (after the 2-byte opcode)', String(bcAck.length), ackShapes.size, '-', '-',
	'payloads=' + [...ackShapes.keys()].join(','));
row('D3-buycount', 'request payload bytes (after the 2-byte opcode)', String(bcReq.length), new Set(bcReq.map(c => hexToBuf(c[DUMP_COLS.hex]).slice(2).toString('hex'))).size, '-', '-',
	'samples=' + [...new Set(bcReq.map(c => hexToBuf(c[DUMP_COLS.hex]).slice(2).toString('hex')))].join(','));

/* D4  -  decode the equip/unequip requests the way MyRoomHandle.Handle_ItemOnOff reads them:
   Int32 itemDescNum at body offset 0 (= frame offset 2), Boolean on/off after it (MyRoomHandle.cs:1283-1296).
   The 8th byte is retained as-is and left uninterpreted; the handler never reads it. */
const onoff = new Map();
const onoffRecs = [];
const tail = new Set();
let onoffFrames = 0;
for (const c of frames) {
	if (c[DUMP_COLS.raw] !== '118' || c[DUMP_COLS.dir] !== 'C->S') continue;
	const b = hexToBuf(c[DUMP_COLS.hex]);
	if (b.length < 7) continue;
	onoffFrames++;
	const key = 'itemDescNum=' + b.readInt32LE(2) + ' on=' + (b[6] ? 1 : 0);
	if (!onoff.has(key)) onoff.set(key, { n: 0, first: c[DUMP_COLS.ts], last: c[DUMP_COLS.ts] });
	const o = onoff.get(key);
	o.n++;
	if (c[DUMP_COLS.ts] < o.first) o.first = c[DUMP_COLS.ts];
	if (c[DUMP_COLS.ts] > o.last) o.last = c[DUMP_COLS.ts];
	onoffRecs.push({ key, item: b.readInt32LE(2), on: b[6] ? 1 : 0, conn: c[DUMP_COLS.conn], ts: c[DUMP_COLS.ts], t: Date.parse(c[DUMP_COLS.ts]) });
	if (b.length > 7) tail.add(b[7]);
}
row('D4-onoff', 'decoded ITEM_ONOFF_REQ frames raw=118', String(onoffFrames), onoff.size, '-', '-',
	'body=Int32 itemDescNum + Boolean on/off (MyRoomHandle.cs:1283-1296); unread trailing bytes=' + [...tail].sort((a, b) => a - b).join(','));
for (const [key, o] of [...onoff.entries()].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]))) {
	row('D4-onoff', key, String(o.n), '-', o.first, o.last, 'usp_item_On when on=1, usp_item_Off when on=0 (MyRoomHandle.cs:2097)');
}

/* D6  -  attribute the stored-procedure failures to the requests that caused them. The Error logs carry only the
   procedure name and the SQL signal text (no account, no item), so the attribution is temporal: each equip request
   is paired with the next unclaimed usp_item_On failure inside 800 ms. The TalesBook branch of Handle_ItemOnOff
   (MyRoomHandle.cs:1288-1291) predicts exactly one swallowed request per connection for item 58018, and that
   prediction is checked here rather than assumed. */
const ERR_LINES = { on: 0, off: 0, limit: 0, stamps: [] };
{
	const errDir = path.join(DUMP_DIR, 'Error');
	if (fs.existsSync(errDir)) {
		for (const f of fs.readdirSync(errDir).sort()) {
			corpusStats.push('Error/' + f + ':sha=' + sha(path.join(errDir, f)));
			for (const l of read(path.join(errDir, f)).split('\n')) {
				const m = l.match(/^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{3}) \+07:00 \[ERR\] (usp_item_On Error|usp_item_Off Error|.*not enough limit count)/);
				if (!m) continue;
				const t = Date.parse(m[1].replace(' ', 'T') + 'Z') - 7 * 3600 * 1000;
				if (/usp_item_On/.test(m[2])) ERR_LINES.on++;
				else if (/usp_item_Off/.test(m[2])) ERR_LINES.off++;
				else ERR_LINES.limit++;
				ERR_LINES.stamps.push({ t, kind: /usp_item_On/.test(m[2]) ? 'on' : /usp_item_Off/.test(m[2]) ? 'off' : 'limit' });
			}
		}
		ERR_LINES.stamps.sort((a, b) => a.t - b.t);
	}
}
const claimed = new Set();
const attrib = new Map();
for (const r of onoffRecs.filter(r => r.on === 1).sort((a, b) => a.t - b.t)) {
	const hit = ERR_LINES.stamps.find((e, i) => e.kind === 'on' && !claimed.has(i) && e.t >= r.t - 50 && e.t <= r.t + 800);
	if (hit) claimed.add(ERR_LINES.stamps.indexOf(hit));
	const o = attrib.get(r.item) || { frames: 0, matched: 0, conns: new Set() };
	o.frames++;
	o.conns.add(r.conn);
	if (hit) o.matched++;
	attrib.set(r.item, o);
}
row('D6-errorlines', 'Agent Error log lines matched (fixed substrings only, no log text published)',
	String(ERR_LINES.on + ERR_LINES.off + ERR_LINES.limit), '-', '-', '-',
	'usp_item_On=' + ERR_LINES.on + ' usp_item_Off=' + ERR_LINES.off + ' not-enough-limit-count=' + ERR_LINES.limit);
for (const [item, o] of [...attrib.entries()].sort((a, b) => b[1].frames - a[1].frames)) {
	row('D6-attribution', 'itemDescNum=' + item + ' equip requests', String(o.frames), String(o.conns.size), '-', '-',
		'usp_item_On failures within 800 ms=' + o.matched + (Number(item) === 58018
			? '; TalesBook branch prediction: frames - connections = ' + (o.frames - o.conns.size) + ' failures expected, ' + o.matched + ' measured (MyRoomHandle.cs:1288-1291)'
			: ''));
}
/* Closure: every request that reached ItemOnOff either failed in the procedure (no reply, MyRoomHandle.cs:2104-2108)
   or produced exactly one ITEM_ONOFF_ACK (MyRoomHandle.cs:2109-2120), unless the account was in a room, in which case
   the agent forwards to the RoomServer instead (MyRoomHandle.cs:2113-2115). The reply count therefore tests the
   reading of the request bodies rather than restating it. */
const swallowed58 = new Set(onoffRecs.filter(r => r.item === 58018 && r.on === 1)
	.sort((a, b) => a.t - b.t)
	.filter((r, i, arr) => arr.findIndex(x => x.conn === r.conn) === i)).size;
const ack1408 = frames.filter(c => c[DUMP_COLS.raw] === '1408' && c[DUMP_COLS.dir] === 'S->C').length;
row('D6-closure', 'ITEM_ONOFF_REQ frames that should be answered', String(onoffFrames - swallowed58 - ERR_LINES.on), String(onoffFrames), '-', '-',
	'=' + onoffFrames + ' decoded requests - ' + swallowed58 + ' TalesBook-swallowed (first 58018 on=1 per connection) - ' +
	ERR_LINES.on + ' procedure failures = predicted agent replies; measured S->C raw 1408 frames=' + ack1408 +
	' (the unmapped number the agent used before this increment demanded wire 716)');

/* D5  -  decode the bag list the way its own serializer writes it (AgentServer.Packet.Send/GET_AVATAR_ITEMS_ACK.cs:12-30):
   a 13-byte header (ushort charid, Int32 position, byte remainpage, Int16 startindex, Int16 count) followed by
   count 36-byte records (3 U16 CPK labels, Int32 descNum, two Int64 times, two Int32 numbers, two bytes of flags).
   The layout is derived from the field types in that constructor, so every frame either matches 13+36n exactly or
   the derivation is wrong; the consistency count below is the check on that. */
const BAG_HDR = 13, BAG_REC = 36;
const bagFrames = frames.filter(c => c[DUMP_COLS.raw] === '1438' && c[DUMP_COLS.dir] === 'S->C');
const toggled = new Set([...onoff.keys()].map(k => Number(k.match(/=(\d+)/)[1])));
const bagState = new Map();
let bagOk = 0, bagDup = 0;
for (const c of bagFrames) {
	const b = hexToBuf(c[DUMP_COLS.hex]);
	const n = b.length >= BAG_HDR + 2 ? b.readInt16LE(11) : -1;
	if (n < 0 || b.length !== BAG_HDR + n * BAG_REC) continue;
	bagOk++;
	const seen = new Set();
	for (let i = 0; i < n; i++) {
		const o = BAG_HDR + i * BAG_REC;
		const desc = b.readInt32LE(o + 6);
		if (!toggled.has(desc)) continue;
		if (seen.has(desc)) bagDup++;
		seen.add(desc);
		const key = 'itemDescNum=' + desc + ' using=' + b[o + 35] + ' hasExpireTime=' + b[o + 34];
		if (!bagState.has(key)) bagState.set(key, { n: 0, first: c[DUMP_COLS.ts], last: c[DUMP_COLS.ts], pos: b.readUInt16LE(o + 2), ch: b.readUInt16LE(o), exp: new Set(), got: new Set() });
		const s = bagState.get(key);
		s.n++;
		s.exp.add(new Date(Number(b.readBigInt64LE(o + 10))).toISOString());
		s.got.add(new Date(Number(b.readBigInt64LE(o + 18))).toISOString());
		if (c[DUMP_COLS.ts] < s.first) s.first = c[DUMP_COLS.ts];
		if (c[DUMP_COLS.ts] > s.last) s.last = c[DUMP_COLS.ts];
	}
}
row('D5-bagack', 'GET_AVATAR_ITEMS_ACK frames matching 13+36n exactly', String(bagOk), String(bagFrames.length), '-', '-',
	'layout from GET_AVATAR_ITEMS_ACK.cs:12-30; duplicate descNums inside one frame=' + bagDup +
	'; position/character labels come from EssenAvatarItemCPKRef (SQL:30758-30820), so the reply carries no table provenance');
for (const [key, s] of [...bagState.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
	row('D5-bagstate', key, String(s.n), '-', s.first, s.last,
		'items the owner toggled, as the server last reported them (position=' + s.pos + ' character=' + s.ch +
		'; m_expireTime=' + [...s.exp].join('/') + ' - the field this codebase uses for durability - m_tGot=' + [...s.got].join('/') +
		'; both decode as epoch-milliseconds, which is the check that the two Int64 widths are right)');
}

/* G  -  what the retained starter dump can and cannot answer, as text only */
const sql = read(SQL);
const g = sqlData(sql);
row('G-note', 'starter-dump-identity', '-', '-', '-', '-', 'file=' + path.basename(SQL) + ' sha256=' + sha(SQL));
if (g.sell) {
	const sellNums = new Set(g.sell.map(r => r[0]));
	const nums = [...sellNums].map(Number).sort((a, b) => a - b);
	row('G-sell', 'essenshopitemselllist fdSellItemNum range', String(g.sell.length), '-', '-', '-',
		'min=' + nums[0] + ' max=' + nums[nums.length - 1]);
	let present = 0, absent = 0; const absentList = [];
	for (const key of buys.keys()) {
		const m = key.match(/sellItemNum=(\d+)/); if (!m) continue;
		if (sellNums.has(m[1])) present++; else { absent++; absentList.push(m[1]); }
	}
	row('G-sell', 'live purchase sellItemNums present in starter dump', String(present), String(absent), '-', '-',
		'present=' + present + ' absent=' + absent + ' absentSample=' + absentList.slice(0, 12).join(','));
}
if (g.lim) {
	const limNums = new Set(g.lim.map(r => r[0]));
	const disp = new Set((g.sell || []).map(r => r[1]));
	let covered = 0; for (const d of disp) if (limNums.has(d)) covered++;
	row('G-limit', 'essenshopbuylimitcount rows', String(g.lim.length), String(covered), '-', '-',
		'displayNums in sell list=' + disp.size + ' of which have a limit row=' + covered);
	const month3 = g.lim.filter(r => Number(r[2]) === 3).length;
	const monthAny = g.lim.filter(r => Number(r[2]) > 0).length;
	row('G-limit', 'month-limit configuration exists in starter data', String(monthAny), String(month3), '-', '-',
		'rows with fdMonthPurchasingLimit>0 / =3');
}
if (g.descex) {
	const flagged = g.descex.filter(r => Number(r[3]) === 1);
	const zeroMin = flagged.filter(r => Number(r[4]) <= 0);
	row('G-expire', 'tblavataritemdescex fdHasExpireTime=1', String(g.descex.length), String(flagged.length), '-', '-',
		'rows total / flagged; of the flagged, fdExpireMinute<=0 = ' + zeroMin.length + ' -> ' + zeroMin.map(r => r[2]).slice(0, 8).join(','));
}

/* ------------------------------------------------------- table scope */
function procTouches(name, table) {
	const i = sql.indexOf('PROCEDURE `' + name + '`');
	if (i < 0) return null;
	const body = sql.slice(i, sql.indexOf('DELIMITER ;', i));
	return { line: sql.slice(0, i).split('\n').length, mentions: (body.match(new RegExp('\\b' + table + '\\b', 'gi')) || []).length, hits: (body.match(new RegExp('UPDATE\\s+' + table + '[^\\n;]{0,110}', 'gi')) || []).map(s => s.replace(/\s+/g, ' ')) };
}
for (const p of ['usp_item_Off', 'usp_item_On', 'usp_alchemist_repairItem']) {
	const t1 = procTouches(p, 'tblAvatarUser'), t2 = procTouches(p, 'tblAvatarUserCharacter');
	row('G-scope', p, String(t1 ? t1.mentions : '-'), String(t2 ? t2.mentions : '-'), '-', '-',
		'def line=' + (t1 ? t1.line : '?') + ' updates=' + (t1 ? t1.hits.slice(0, 2).join(' /// ') : 'proc not in retained dump'));
}
const loadProc = 'usp_getCharacterAvatarItem';
const loadIdx = sql.indexOf('PROCEDURE `' + loadProc + '`');
const loadBody = loadIdx < 0 ? '' : sql.slice(loadIdx, sql.indexOf('DELIMITER ;', loadIdx));
const loadUnions = (loadBody.match(/\bUNION\b/gi) || []).length;
const loadChar = (loadBody.match(/tblAvatarUserCharacter/gi) || []).length;
row('G-scope', 'usp_getCharacterAvatarItem reads the character table', '-', String(loadChar), '-', '-',
	'def line=' + (loadIdx < 0 ? '?' : sql.slice(0, loadIdx).split('\n').length) + ' unions=' + loadUnions);

/* ------------------------------------------------------------------ F2 (Task 14 §7.5)
   The Shu system as this corpus shows it AND as the shipped table decides it today. Both halves have to be
   said, because the register is a first-seen table: an untranslated row is history, not a current verdict.
   Before Task 14.7 the agent declared eServer_CHANNEL_INFO_REQ = 1979 (Opcodes.cs:436), the number the R187237
   CSV gives to SHU_PROTOCOL (csv/trgame_unpacked_opcode.csv:1965), and that logical owned the RX key both Shu
   rows need; 14.7 moved it to 1811, so the walk keeps Shu in both directions. The numbers below are read off
   the same shipped walk every other row uses, so this census cannot describe a table it no longer has. */
const shuRxKept = walk.rxKept.get(1979);
const shuTxKept = walk.txKept.get(850);
const channelEntry = walk.entries.find(e => e.name === 'eServer_CHANNEL_INFO_REQ');
const shuRxState = shuRxKept === undefined ? 'the shipped walk keeps no mapping for RX 1979 today'
	: 'the shipped walk maps RX 1979->' + shuRxKept + ' today';
const shuTxState = shuTxKept === undefined ? 'logical 850 has no kept TX wire today'
	: 'the shipped walk keeps TX 850->' + shuTxKept + ' today';
emitPair('F-wire-RX', 'C->S', '1979', '1979', 'no',
	'a Shu request arriving untranslated on raw 1979 was routed by logical to the channel-info case at ClientConnection.cs:1683, which runs LobbyHandle.Handle_GetOfficialCompetitionOpenTime (LobbyHandle.cs:911-914) instead of ShuSystemHandle; ' + shuRxState);
emitPair('F-wire-TX', 'S->C', '850', '850', 'no',
	'the login burst writes its Shu list and status with logical 850 (LoginTrafficManager.cs:179,181), which left untranslated on wire 850, the number the CSV calls eServer_TALESKNIGHT_REINFORCE_UNIT_REQ (csv/trgame_unpacked_opcode.csv:844); ' + shuTxState);
emitPair('F-cost-channel', 'C->S', '1811', '1979', 'yes',
	'the live channel-info pair the 14.6 diagnosis measured as the cost of demanding Shu. eServer_CHANNEL_INFO_REQ is declared ' + channelEntry.raw + '->' + channelEntry.logical + ' in the shipped table now, so these rows are pre-14.7 history rather than a standing casualty');
emitPair('F-cost-answer', 'S->C', '693', '2055', 'yes',
	'what the server answers a Shu request with; the same tuple also carries genuine channel-info answers, so this is an upper bound on the misdispatch replies');

/* The first Int32 after the opcode is the Shu inner protocol: ClientConnection.cs:1007-1009 reads one byte back
   and switches on it, so decoding at frame offset 2 is what the shipped dispatcher itself does. The member names
   are read out of eShuProtocol.cs rather than hard-coded here, because two of its values are aliases (3 and 20)
   and a hand-copied table would hide that. */
const shuNames = new Map();
const shuEnumSrc = read(path.join(ROOT, 'AgentServer', 'AgentServer.Structuring.Opcode', 'eShuProtocol.cs'));
for (const m of shuEnumSrc.matchAll(/^[\t ]*([A-Z][A-Z0-9_]*) = (\d+),/gm)) {
	if (!shuNames.has(m[2])) shuNames.set(m[2], []);
	if (!shuNames.get(m[2]).includes(m[1])) shuNames.get(m[2]).push(m[1]);
}
row('F-note', 'eShuProtocol values declared more than once', String([...shuNames].filter(([, v]) => v.length > 1).length),
	'-', '-', '-', [...shuNames].filter(([, v]) => v.length > 1).map(([k, v]) => k + '=' + v.join('/')).join(' ') +
	' | an incoming frame carrying one of these numbers cannot be classified by value alone');

/* Which shipped serializer puts a given inner number on the wire, read off the packet classes rather than
   asserted here: every one of them writes eServer_SHU_PROTOCOL and then its own eShuProtocol member, so the
   inner value identifies the writer. A value no shipped class writes is reported as such instead of being
   quietly attributed to the closest file. */
const shuWriters = new Map();
const shuToValue = new Map();
for (const [v, names] of shuNames) for (const n of names) shuToValue.set(n, v);
for (const f of fs.readdirSync(path.join(ROOT, 'AgentServer', 'AgentServer.Packet.Send'))) {
	if (!f.endsWith('.cs')) continue;
	const t = read(path.join(ROOT, 'AgentServer', 'AgentServer.Packet.Send', f));
	const op = t.indexOf('WriteOP(Opcodes.eServer_SHU_PROTOCOL)');
	const inner = t.match(/Write\(\(int\)eShuProtocol\.([A-Z0-9_]+)\)/);
	if (op < 0 || !inner || !shuToValue.has(inner[1])) continue;
	const val = shuToValue.get(inner[1]);
	if (!shuWriters.has(val)) shuWriters.set(val, []);
	shuWriters.get(val).push(f + ':' + t.slice(0, op).split('\n').length);
}
function shuInnerCensus(dir, raw, kind, label) {
	const by = new Map();
	for (const c of frames) {
		if (c[DUMP_COLS.raw] !== raw || c[DUMP_COLS.dir] !== dir) continue;
		const b = hexToBuf(c[DUMP_COLS.hex]);
		const inner = b && b.length >= 6 ? String(b.readInt32LE(2)) : 'unreadable';
		let o = by.get(inner);
		if (!o) { o = { frames: 0, conns: new Set(), lens: new Set(), first: c[DUMP_COLS.ts], last: c[DUMP_COLS.ts] }; by.set(inner, o); }
		o.frames++;
		o.conns.add(c[DUMP_COLS.conn]);
		o.lens.add(c[DUMP_COLS.len]);
		if (c[DUMP_COLS.ts] < o.first) o.first = c[DUMP_COLS.ts];
		if (c[DUMP_COLS.ts] > o.last) o.last = c[DUMP_COLS.ts];
	}
	for (const [inner, o] of [...by.entries()].sort((x, y) => y[1].frames - x[1].frames)) {
		row(kind, dir + ' raw=' + raw + ' inner=' + inner, String(o.frames), String(o.conns.size), o.first, o.last,
			'eShuProtocol value ' + inner + ' = ' + ((shuNames.get(inner) || ['?']).join('/')) + ' | lengths=' + [...o.lens].join(',') +
			' | writer(s): ' + ((shuWriters.get(inner) || ['no shipped Packet.Send class writes this value']).join(', ')) + ' | ' + label);
	}
}
shuInnerCensus('S->C', '850', 'F-inner-TX', 'every one of these frames left on a wire number the R187237 client reads as a different system');

/* Which inners the shipped dispatcher actually has an arm for, read off the nested switch rather than copied:
   the case labels are the only thing that decides whether a request can be answered at all, and this file has
   already carried one hand-copied line range that drifted. */
const ccLines = read(path.join(ROOT, 'AgentServer', 'AgentServer.Network.Connection', 'ClientConnection.cs')).split(/\r?\n/);
const swIdx = ccLines.findIndex((l) => l.includes('switch (shuProtocol)'));
if (swIdx < 0) throw new Error('ClientConnection.cs no longer has the Shu nested switch this census reads');
let endIdx = swIdx;
for (let i = swIdx; i < ccLines.length; i++) if (/^\t+case eShuProtocol\./.test(ccLines[i])) endIdx = i;
while (endIdx + 1 < ccLines.length && ccLines[endIdx + 1].trim() !== '}') endIdx++;
const shuArms = ccLines.slice(swIdx, endIdx + 1).filter((l) => /^\t+case eShuProtocol\./.test(l))
	.map((l) => shuToValue.get(l.match(/eShuProtocol\.([A-Z0-9_]+)/)[1])).filter((v) => v !== undefined);
const shuHasDefault = ccLines.slice(swIdx, endIdx + 1).some((l) => /^\t+default:/.test(l));
const shuSwitchNote = 'the inner switch at ClientConnection.cs:' + (swIdx + 1) + '-' + (endIdx + 1) +
	' arms ' + [...new Set(shuArms)].sort((a, b) => a - b).join(',') + '; it has ' +
	(shuHasDefault ? 'a default arm, so an unarmed inner is logged and answered with nothing' : 'no default arm, so an unarmed inner is dropped without a trace');
shuInnerCensus('C->S', '1979', 'F-inner-RX', shuSwitchNote);

const shuAnswered = new Map();
for (const c of frames) {
	if (c[DUMP_COLS.raw] !== '1979' || c[DUMP_COLS.dir] !== 'C->S') continue;
	const t0 = Date.parse(c[DUMP_COLS.ts]);
	const after = frames.filter(x => x[DUMP_COLS.dir] === 'S->C' && x[DUMP_COLS.conn] === c[DUMP_COLS.conn] &&
		Date.parse(x[DUMP_COLS.ts]) >= t0 && Date.parse(x[DUMP_COLS.ts]) - t0 <= 1000);
	after.sort((a, b) => Date.parse(a[DUMP_COLS.ts]) - Date.parse(b[DUMP_COLS.ts]));
	const r = after[0];
	const k = r ? 'raw=' + r[DUMP_COLS.raw] + ' ' + r[DUMP_COLS.rawName] + ' len=' + r[DUMP_COLS.len] +
		' +' + (Date.parse(r[DUMP_COLS.ts]) - t0) + 'ms' : 'no S->C frame at all in the following 1 s';
	shuAnswered.set(k, (shuAnswered.get(k) || 0) + 1);
}
const shuAnswerTotal = [...shuAnswered.values()].reduce((a, b) => a + b, 0);
const shuAnswerOnWire = [...shuAnswered.entries()].filter(([k]) => k.startsWith('raw=' + shuTxKept + ' '));
const shuAnswerOnWireCount = shuAnswerOnWire.reduce((a, [, v]) => a + v, 0);
const shuAnswerSilent = shuAnswered.get('no S->C frame at all in the following 1 s') || 0;
row('F-answer', 'reply that follows a captured Shu request', String(shuAnswerTotal),
	'-', '-', '-', [...shuAnswered.entries()].map(([k, v]) => v + 'x ' + k).join('; ') +
	' | the wire a Shu reply is judged on is the one the shipped walk keeps for logical 850 (' + shuTxKept + '): ' +
	shuAnswerOnWire.length + ' distinct / ' + shuAnswerOnWireCount + ' of ' + shuAnswerTotal +
	' requests answered on it, ' + shuAnswerSilent + ' with no S->C frame within 1 s' +
	(shuAnswerOnWireCount > 0 ? '  -  a Shu serializer did answer a Shu request in this corpus'
		: '  -  no Shu serializer answered a Shu request in this corpus'));

/* The Shu data layer, checked against the retained starter schema instead of assumed: every procedure the shipped
   handlers call is defined, the static reference tables are seeded, and the per-account tables start empty - which
   is the expected shape of a fresh install and not itself a defect. Only counts and line numbers are published;
   no SQL text and no row data. */
for (const p of ['usp_shu_getUserCharacterItemList', 'usp_shu_getUserStatusInfo', 'usp_shu_changeCurrentShu',
		'usp_shu_exploreCheck', 'usp_shu_hatch', 'usp_shu_managerAction', 'usp_shu_useItem', 'usp_shu_checkSatiety']) {
	const at = sql.indexOf('PROCEDURE `' + p + '`');
	row('F-data-proc', p, at < 0 ? '0' : '1', '-', '-', '-',
		'def line=' + (at < 0 ? 'ABSENT from the retained starter dump' : sql.slice(0, at).split('\n').length));
}
for (const t of ['usershuinfo', 'usershuiteminfo', 'usershuavatarinfo', 'usershucharacterinfo', 'usershustatus',
		'usershuexploreinfo', 'essenshuiteminfo', 'essenshuegginfo', 'essenshuexploremapinfo', 'essenshustatusinfo']) {
	const at = sql.indexOf('CREATE TABLE `' + t + '`');
	const seed = (sql.match(new RegExp('INSERT INTO `' + t + '`', 'g')) || []).length;
	row('F-data-table', t, at < 0 ? '0' : '1', String(seed), '-', '-',
		'schema line=' + (at < 0 ? 'ABSENT' : sql.slice(0, at).split('\n').length) +
		(t.startsWith('essen') ? ' | static reference data' : ' | per-account state, so zero seeded rows is the expected shape'));
}
const shuPeriod = sql.match(/shuSystemStatusCheckPeriod',\s*'([^']*)'/);
const shuProcDecls = [...sql.matchAll(/PROCEDURE `([^`]+)`/g)].map(m => ({ at: m.index, name: m[1] }));
const shuPeriodReaders = [];
for (const m of sql.matchAll(/shuSystemStatusCheckPeriod/g)) {
	const lineStart = sql.lastIndexOf('\n', m.index) + 1;
	const line = sql.slice(lineStart, sql.indexOf('\n', m.index));
	if (/^INSERT INTO/.test(line)) { shuPeriodReaders.push('seeded in the ' + line.match(/INSERT INTO `([^`]+)`/)[1] + ' INSERT'); continue; }
	const before = shuProcDecls.filter(d => d.at < m.index).pop();
	shuPeriodReaders.push((before ? before.name : 'unattributed') + ' line=' + sql.slice(0, m.index).split('\n').length);
}
row('F-data-setting', 'shuSystemStatusCheckPeriod', shuPeriod ? '1' : '0', '-', '-', '-',
	'seeded value=' + (shuPeriod ? shuPeriod[1] : 'ABSENT') + ' minutes | ' + shuPeriodReaders.join(', ') +
	' | the three reads are what turns fdEquipMinute into a next-check time');

/* How wide the collision actually reaches in source, measured by counting the identifier rather than by guessing:
   the renumbering option below is only cheap if the member is named in a handful of places. */
const shuCsFiles = [];
(function shuWalk(dir) {
	for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
		if (e.isDirectory()) { if (e.name !== 'obj' && e.name !== 'bin') shuWalk(path.join(dir, e.name)); }
		else if (e.name.endsWith('.cs')) shuCsFiles.push(path.join(dir, e.name));
	}
})(path.join(ROOT, 'AgentServer'));
function shuSites(name) {
	let files = 0, hits = 0;
	for (const f of shuCsFiles) {
		const n = (read(f).match(new RegExp('\\b' + name + '\\b', 'g')) || []).length;
		if (n) { files++; hits += n; }
	}
	return { files, hits };
}
for (const id of ['eServer_CHANNEL_INFO_REQ', 'eServer_SHU_PROTOCOL', 'Shu_CheckSatiety']) {
	const s = shuSites(id);
	row('F-surface', id, String(s.files), String(s.hits), '-', '-',
		s.files + ' file(s) under AgentServer name this identifier ' + s.hits + ' time(s)' +
		(id === 'Shu_CheckSatiety' && s.hits <= 1 ? ' | declared and never called, so usp_shu_checkSatiety is unreachable from the shipped agent' : ''));
}

/* The collision has a second shape, and the shipped walk answers it rather than this file asserting it.
   Raw 1979 cannot become a Shu input while logical 1979 is the kept output of the channel-info row, so giving
   that row a different *agent-side* number frees 1979 in both directions at once. The wire numbers do not move:
   the channel-info request still arrives on 1811 and still leaves on 1811.
   The candidate is derived, not chosen: the first number at or above 1900 that no manifest row uses in either
   column, that Opcodes.cs does not declare and that the R187237 CSV does not already hand to another system as a
   wire number, so the proposal cannot create a second collision while fixing the first. A control run with a
   number that IS already kept shows that the instrument can see a collision when there is one, so a clean result
   above means something. */
const shuDeclared = new Set();
for (const m of read(path.join(ROOT, 'AgentServer', 'AgentServer.Structuring.Opcode', 'Opcodes.cs')).matchAll(/=\s*(\d+)\b/g)) shuDeclared.add(m[1]);
const shuManifestNums = new Set();
for (const e of walk.entries) { shuManifestNums.add(String(e.raw)); shuManifestNums.add(String(e.logical)); }
const shuCsvWires = new Set();
for (const m of read(path.join(ROOT, 'csv', 'trgame_unpacked_opcode.csv')).matchAll(/^(\d+),/gm)) shuCsvWires.add(m[1]);
let shuFree = -1, shuCsvClash = -1;
for (let n = 1900; n < 3000; n++) {
	if (shuDeclared.has(String(n)) || shuManifestNums.has(String(n))) continue;
	if (shuCsvWires.has(String(n))) { if (shuCsvClash < 0) shuCsvClash = n; continue; }
	shuFree = n;
	break;
}
const shuBusy = [...walk.txKept.keys()].find(k => k !== 1979);

function shuRenumber(newLog, extraRx, extraTx) {
	const patched = walk.entries.map(e => e.name === 'eServer_CHANNEL_INFO_REQ' ? Object.assign({}, e, { logical: newLog }) : e);
	const aprRx = walk.appRx.map(p => p[1] === 1979 ? [p[0], newLog] : p);
	const aprTx = walk.appTx.map(p => p[0] === 1979 ? [newLog, p[1]] : p);
	const rx = walk.walkWith(true, patched, aprRx, walk.demandRx.concat(extraRx));
	const tx = walk.walkWith(false, patched, aprTx, walk.demandTx.concat(extraTx));
	const pair = (src, dir, k) => {
		const e = src.find(x => String(dir === 'rx' ? x.raw : x.logical) === String(k));
		if (!e) return 'key ' + k + ' (no manifest row carries that number in this direction)';
		return e.name + '(' + k + '->' + (dir === 'rx' ? e.logical : e.raw) + ')';
	};
	const diff = (w2, w1, dir) => ({
		lost: [...w1.keys()].filter(k => !w2.has(k)).map(k => pair(walk.entries, dir, k)),
		gained: [...w2.keys()].filter(k => !w1.has(k)).map(k => pair(patched, dir, k)),
	});
	return { rx, tx, dRx: diff(rx.kept, walk.rxKept, 'rx'), dTx: diff(tx.kept, walk.txKept, 'tx'),
		shuRx: rx.kept.get(1979), shuTx: tx.kept.get(850),
		chanRx: rx.kept.get(1811), chanTx: tx.kept.get(newLog) };
}
const shuOpts = [
	['renumber to the derived free number and seed both Shu pairs', shuFree, true],
	['control: renumber to a number the shipped TX table already keeps', shuBusy, true],
	['control: same free number, Shu pairs NOT seeded by this instrument', shuFree, false],
].map(([label, newLog, seedShu]) => ({ label, newLog, r: shuRenumber(newLog, seedShu ? [[1979, 850]] : [], seedShu ? [[850, 1979]] : []) }));

for (const o of shuOpts) {
	const r = o.r;
	/* Key 1979 leaving the TX table is the renumber itself, not a casualty, when the channel-info pair reappears
	   under the candidate key. Saying so in the row keeps a reader from counting a move as a loss. */
	const moved = r.chanTx === 1811 ? ' | (the TX pair keyed 1979 did not vanish, it is the renumbered channel-info row: ' + o.newLog + '->1811)' : '';
	row('F-option2', o.label, String(r.rx.kept.size), String(r.tx.kept.size), '-', '-',
		'candidate logical=' + o.newLog + (o.newLog === shuFree
			? ' (free in Opcodes.cs, in the manifest and as a CSV wire number; first CSV-held number skipped was ' + shuCsvClash + ')'
			: ' (deliberately taken from the shipped TX table)') +
		' | RX kept ' + walk.rxKept.size + '->' + r.rx.kept.size + ', TX kept ' + walk.txKept.size + '->' + r.tx.kept.size +
		' | shipped pairs no longer kept: RX=' + (r.dRx.lost.length ? r.dRx.lost.join(',') : 'none') +
		', TX=' + (r.dTx.lost.length ? r.dTx.lost.join(',') : 'none') +
		' | newly kept: RX=' + (r.dRx.gained.length ? r.dRx.gained.join(',') : 'none') +
		', TX=' + (r.dTx.gained.length ? r.dTx.gained.join(',') : 'none') +
		' | Shu: RX 1979->' + r.shuRx + ', TX 850->' + r.shuTx +
		' | channel-info: RX 1811->' + r.chanRx + ' (want ' + o.newLog + '), TX ' + o.newLog + '->' + r.chanTx + ' (want 1811)' + moved +
		' | MEASURED IN THE WALK MIRROR ONLY: no shipped file was changed, nothing was activated, and this row is not an approval');
}
const noSeed = shuOpts[2].r;
row('F-option2-verdict', 'does freeing 1979 need a new demand at all', String(noSeed.rx.kept.size), String(noSeed.tx.kept.size), '-', '-',
	'the manifest already carries both eServer_SHU_PROTOCOL rows (RX 1979->850, TX 850->1979), they are only excluded by the chain guard; ' +
	'with the renumber and no seeded demand the walk keeps RX 1979->' + noSeed.shuRx + ' and TX 850->' + noSeed.shuTx +
	' and the channel-info row keeps working as 1811->' + noSeed.chanRx + ' / ' + shuOpts[2].newLog + '->' + noSeed.chanTx +
	' | so the blocker is the agent-side logical 1979, not a missing mapping' +
	' | MEASURED IN THE WALK MIRROR ONLY and NOT APPLIED: changing Opcodes.cs:436 is a production edit that needs the owner\'s approval first');

/* ------------------------------------------------- which kinds measure what
   The reproduction check in tools/check_census_reproduction.js only tolerates a shrunken or vanished count for a
   kind whose evidence the server itself throws away, so the classification has to live here, next to the code
   that reads each corpus, and has to cover every kind this tool emits. A kind that appears in a row and in none
   of the three sets makes this generator fail rather than let the row be silently tolerated (or silently pinned)
   by the comparator. */
const APPEND_ONLY_KINDS = [
	// opcodes_seen.tsv: one deduped row per (direction, raw, logical, mapping, connection), never truncated.
	'A-demand-RX', 'A-demand-TX', 'A-kept-TX', 'A-wardrobe-RX', 'A-wardrobe-TX-unmapped', 'B-identity',
	'F-cost-answer', 'F-cost-channel', 'F-wire-RX', 'F-wire-TX',
];
const ROTATING_KINDS = [
	// protocol_dump.tsv* (shifted out at ProtocolDumpMaxFiles) and bin/Logs/Agent/Error/*.log (pruned by hand).
	'C-body', 'C-note', 'D-note', 'D-buy', 'D2-note', 'D2-outcome', 'D3-buycount', 'D4-onoff',
	'D5-bagack', 'D5-bagstate', 'D6-attribution', 'D6-closure', 'D6-errorlines', 'F-answer',
	'F-inner-RX', 'F-inner-TX',
];
const STATIC_KINDS = [
	// Read from files this workspace owns and never rotates: the shipped walk/manifest/source and the starter SQL.
	'F-candidate', 'F-data-proc', 'F-data-setting', 'F-data-table', 'F-note', 'F-option2', 'F-option2-verdict',
	'F-surface', 'F-today', 'G-expire', 'G-limit', 'G-note', 'G-scope', 'G-sell',
];
{
	const classified = new Set([].concat(APPEND_ONLY_KINDS, ROTATING_KINDS, STATIC_KINDS));
	const emitted = new Set();
	for (const line of out) {
		if (line.startsWith('#') || line === HDR.join('\t')) continue;
		emitted.add(line.split('\t')[0]);
	}
	const unknown = [...emitted].filter(k => !classified.has(k));
	const unused = [...classified].filter(k => !emitted.has(k));
	if (unknown.length) {
		console.error('CENSUS KIND CLASSIFICATION IS OUT OF DATE.');
		console.error('  unclassified kinds emitted: ' + unknown.join(', '));
		console.error('  every kind must be named in exactly one of APPEND_ONLY_KINDS / ROTATING_KINDS / STATIC_KINDS,');
		console.error('  because that list is what the reproduction check uses to decide what may legitimately shrink.');
		process.exit(1);
	}
	// A classified kind that emits nothing this time is not an error: several subjects only exist while the
	// corpus holds the frames behind them (F-inner-TX has no S->C raw=850 frame in the retained dump today).
	// It is printed, because a kind nobody renders is a kind whose classification no test covers.
	if (unused.length) console.error('note: classified but not emitted this render: ' + unused.join(', '));
}
out.push('# rotating_kinds: ' + ROTATING_KINDS.join(','));
out.push('# append_only_kinds: ' + APPEND_ONLY_KINDS.join(','));
out.push('# static_kinds: ' + STATIC_KINDS.join(','));
out.push('# corpus_identity: ' + corpusStats.join(','));
// The register in colon-keyed form, because that is the key tools/check_census_reproduction.js enforces as
// monotone: opcodes_seen.tsv is append-only, so a render that sees fewer rows than the artifact pinned is the
// register having lost rows, and the check says so instead of relying on this comment.
out.push('# input_rows: ' + reg.length);
out.push('# input_sha256: ' + sha(REG));

out.push('# populations\tRX kept=' + walk.rxKept.size + ' excluded=' + walk.rxExcluded +
	'\tTX kept=' + walk.txKept.size + ' excluded=' + walk.txExcluded +
	'\tmanifest=' + walk.entries.length + '\tdemandedRx=' + walk.demandRx.length + '\tdemandedTx=' + walk.demandTx.length);
fs.writeFileSync(OUT, out.join('\n') + '\n');
console.log('wrote ' + OUT + ' lines=' + out.length + ' registerRows=' + reg.length + ' dumpFrames=' + frames.length);

/* ------------------------------------------------------------ helpers */
function sqlData(text) {
	return { sell: tuplesOf(text, 'essenshopitemselllist', 7), lim: tuplesOf(text, 'essenshopbuylimitcount', 6), descex: tuplesOf(text, 'tblavataritemdescex', 6) };
}
function tuplesOf(text, table, ncols) {
	const head = 'INSERT INTO `' + table + '` VALUES ';
	const i = text.indexOf(head);
	if (i < 0) return null;
	let p = i + head.length, depth = 0, cur = '', q = false;
	const rows = [];
	for (; p < text.length; p++) {
		const c = text[p];
		if (q) { cur += c; if (c === "'" && text[p - 1] !== '\\') q = false; continue; }
		if (c === "'") { q = true; cur += c; continue; }
		if (c === '(') { depth++; if (depth === 1) { cur = ''; continue; } }
		if (c === ')') { depth--; if (depth === 0) { rows.push(splitRow(cur)); cur = ''; continue; } }
		if (depth === 0 && c === ';') break;
		if (depth > 0) cur += c;
	}
	return rows.filter(r => r.length >= ncols);
}
function splitRow(r) {
	const o = []; let cur = '', q = false;
	for (const c of r) { if (c === "'") { q = !q; cur += c; } else if (c === ',' && !q) { o.push(cur.trim()); cur = ''; } else cur += c; }
	o.push(cur.trim());
	return o;
}
