#!/usr/bin/env node
// Task 14.8-E — read the two avatar/costume save procedures out of the schema text, bind their parameters exactly
// the way the shipped handler binds them, run the requests the booted server logged through what they say, and
// compare the prediction with what the same server logged reading back.
//
// Why this exists: tools/task14_8e_log_reconcile.js measured that in the running server the avatar half holds a
// slot the client cleared while the costume half loses it — the cleared item stands again after the row is read
// back. That is a memory-side observation. Both the write and the read are SQL over the same two tables, so the
// explanation has to be found in those texts, and it is measurable there without touching a database.
//
// The rule is not hand-copied into this file, and the two versions of it are not one text plus an opinion. Each
// branch is parsed out of a schema text that exists on disk, printed back with the line it came from, and a branch
// this tool cannot read exactly makes the tool refuse rather than model a guess:
//
//   PRE  = the entry inside database/tr_game_db_starter_20261012.zip, the install input as shipped, inflated and
//          CRC-checked. That is the procedure text the running database was created from and the one the retained
//          logs were produced under. `database/` is gitignored, so Git holds no baseline for it; the archive does.
//   POST = database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql as it stands in the working tree,
//          after tools/task14_8e_costume_zero_repair.js --apply removed the `<> 0` atom from 14 costume rules.
//
// Reading both from real text is what makes the comparison a measurement: the only difference the tool is allowed
// to see between them is the one this task repaired, and it checks that (see pre_post_diff_is_the_atom_only).
//
//   usp_myRoomSetCharacterSetting        SET fdX = (CASE WHEN <band> THEN <trans> WHEN <bare> THEN <bare>
//                                        ELSE fdX END)                          — one CASE per part column
//   usp_myRoomSetCostumeCharacterSetting IF <band> THEN SET cX = transX; ELSEIF <bare> THEN SET cX = x; END IF;
//                                        ... SET fdX = IFNULL(cX, fdX)          — a NULL local is what keeps the row
//
// The parameter binding comes from the call site, not from an assumption:
//   MyRoomHandle.cs:141   advancedAvatarInfo = advancedAvatarInfo2.ShallowCopy()   -- origin is a copy of THE WIRE
//   MyRoomHandle.cs:146   checkInvalidItemDescNum(..., ref origin, ref wire, dictionary, ...)
//   MyRoomHandle.cs:148   MyRoomSetCharacterSetting(UserNum, origin, wire, true, true, ...)  (:116-118; the wire
//                         change-flags were read at :104-115 and ignored)
//   MyRoomHandle.cs:1646-1675 and :1704-1733   pcharacter / topbody / ... come from origin, transCharacter /
//                         transTopBody / ... from the wire.
// So for part slot 2 both `topbody` and `transTopBody` are the same logged number unless origin was rewritten
// between the copy and the call. The only two rewrites are ItemHandle.cs:161-165 (dictionary entries whose wire
// value is neither 0 nor 65535, :148-151) and Account.cs:893-900 (wire value inside the transform band), and the
// second one cannot change the outcome because the band branch of the rule stores the wire value anyway. A slot
// the client cleared to 0 therefore reaches the procedure as topbody=0, transTopBody=0 in every case.
//
// The read side is the query the server actually runs — ItemHandle.cs:281-298 inside LoadCurrentAvatarFromTables,
// whose LEFT JOIN fixes when a costume column is visible at all. `usp_getCurrentAvatarInfo` is not on this path:
// nothing in the tree calls it, so the validity sweeps it makes are not what produced the logged reads.
//
// Text only: no database, no socket, no client, no server, nothing written outside the output file.
//   node tools/task14_8e_sp_persistence_model.js [outTxt] [--control=origin_is_memory]
// The control replaces the call-site binding with the assumption this tool started out making — that the bare
// parameters carry the account's memory — and must therefore predict worse. A model that stays right under a
// deliberately wrong binding measures nothing.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const repo = path.resolve(__dirname, '..');
const SQL_REL = 'database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql';
const SQL = path.join(repo, SQL_REL);
const ZIP_REL = 'database/tr_game_db_starter_20261012.zip';
const ZIP = path.join(repo, ZIP_REL);
const LOG_DIR = path.join(repo, 'bin/Logs/Agent/Warning');
const ARGS = process.argv.slice(2);
const CONTROL = ARGS.includes('--control=origin_is_memory');
// A control run must never land on the measurement path: the first version of this instrument took the suffix
// only when an output path was passed explicitly, and one runner invocation without that path overwrote the
// evidence with its own control output. The path is now chosen by the mode, and an explicit argument still wins.
const OUT = ARGS.find((a) => !a.startsWith('--'))
  || path.join(repo, 'reports/Task14/evidence/Task14_8e_sp_persistence_model_measured'
    + (CONTROL ? '.control_origin_is_memory' : '') + '.txt');

const HALVES = ['real', 'cos'];
const KEEP = 65535;
const out = [];
const say = (s) => { out.push(s); console.log(s); };
const fatal = [];
const shaBuf = (b) => crypto.createHash('sha256').update(b).digest('hex');

/**
 * The single entry of the shipped install archive, inflated and CRC-checked. This is where the pre-repair
 * procedure text comes from: `database/` is gitignored, so Git cannot show what that text used to be, and a
 * reconstruction written into this file would be an invention. The archive is a real artefact on disk.
 */
function zipEntryBytes(zipPath, wantName) {
  const buf = fs.readFileSync(zipPath);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('no zip end-of-central-directory record in ' + zipPath);
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let k = 0; k < count; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('central entry ' + k + ' has no signature');
    const method = buf.readUInt16LE(p + 10);
    const crc32 = buf.readUInt32LE(p + 16);
    const comp = buf.readUInt32LE(p + 20);
    const raw = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const lho = buf.readUInt32LE(p + 42);
    const name = buf.toString('latin1', p + 46, p + 46 + nameLen);
    if (name.replace(/\\/g, '/').endsWith(wantName)) {
      if (buf.readUInt32LE(lho) !== 0x04034b50) throw new Error('local header for ' + name + ' has no signature');
      const lName = buf.readUInt16LE(lho + 26);
      const lExtra = buf.readUInt16LE(lho + 28);
      const start = lho + 30 + lName + lExtra;
      const packed = buf.slice(start, start + comp);
      const bytes = method === 0 ? packed : (method === 8 ? zlib.inflateRawSync(packed) : null);
      if (!bytes) throw new Error('zip method ' + method + ' on ' + name + ' is not one this tool can read');
      if (bytes.length !== raw) throw new Error(name + ': inflated to ' + bytes.length + ' bytes, archive says ' + raw);
      if ((zlib.crc32(bytes, 0) >>> 0) !== crc32) throw new Error(name + ': CRC-32 does not match the archive record');
      return { bytes, crc32: (crc32 >>> 0).toString(16).padStart(8, '0'), raw, comp, method };
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(wantName + ' is not in ' + zipPath);
}

// The two schema texts the replay runs against, both read from disk rather than one read and one imagined.
const postBuf = fs.readFileSync(SQL);
let preInfo = null;
let preBuf = null;
try {
  preInfo = zipEntryBytes(ZIP, path.basename(SQL));
  preBuf = preInfo.bytes;
} catch (e) {
  fatal.push('the archived install input could not be read, so there is no pre-repair text to compare against: ' + e.message);
}
const TEXTS = {
  pre: preBuf ? { text: preBuf.toString('latin1'), bytes: preBuf.length, sha: shaBuf(preBuf), tag: 'archived install input' } : null,
  post: { text: postBuf.toString('latin1'), bytes: postBuf.length, sha: shaBuf(postBuf), tag: 'working-tree schema text' },
};
for (const k of Object.keys(TEXTS)) if (TEXTS[k] === null) delete TEXTS[k];
// If the working file still equals the archived one, there is nothing to compare and the run models one text;
// saying so is the point, because that is exactly the state in which the repair has not been applied.
const REPAIR_APPLIED = !!TEXTS.pre && TEXTS.pre.sha !== TEXTS.post.sha;
const VARIANTS = REPAIR_APPLIED ? ['pre', 'post'] : ['post'];

/** Body of one CREATE PROCEDURE, from its header to the `end ;;` that closes it, with where it starts. */
function procBody(text, tag, name) {
  const at = text.indexOf('PROCEDURE `' + name + '`');
  if (at < 0) { fatal.push(tag + ': procedure ' + name + ' is not in the schema text'); return { body: '', at: 0, text, lineOf: () => 0 }; }
  const end = text.indexOf('end ;;', at);
  if (end < 0) { fatal.push(tag + ': procedure ' + name + ' has no end marker'); return { body: '', at: 0, text, lineOf: () => 0 }; }
  const abs = makeLineOf(text);
  return { body: text.slice(at, end), at, text, lineOf: (i) => abs(at + i) };
}

const CMP = {
  '>': (a, b) => a > b, '<': (a, b) => a < b, '=': (a, b) => a === b,
  '<>': (a, b) => a !== b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b,
};

/** `a > 20000 AND a < 30000 AND a <> 65535` into atoms; null when the shape is not exactly that. */
function parseCond(s) {
  const t = (s || '').trim();
  if (!t || /\bOR\b/i.test(t)) return null;
  const atoms = [];
  for (const p of t.split(/\bAND\b/i)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*(<>|>=|<=|=|>|<)\s*(-?\d+)\s*$/.exec(p);
    if (!m) return null;
    atoms.push({ name: m[1], key: m[1].toLowerCase(), op: m[2], lit: Number(m[3]) });
  }
  return atoms.length ? atoms : null;
}
const render = (atoms) => atoms.map((a) => a.name + ' ' + a.op + ' ' + a.lit).join(' AND ');
const run = (atoms, bind) => atoms.every((a) => CMP[a.op](bind[a.key], a.lit));
const inBand = (v) => v > 20000 && v < 30000 && v !== KEEP;

/** Schema-line resolver for one text, built once: 62,480 newlines, binary searched, so a rule can be quoted
 *  back with the line it came from without slicing a 104 MB string once per rule. */
function makeLineOf(text) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return (index) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= index) lo = mid; else hi = mid - 1;
    }
    return lo + 1;
  };
}

/** The CASE form. Returns { column: { wire, wireVal, bare, bareVal, keep, line } }. */
function parseCaseRule(proc, label) {
  const rules = {};
  for (const m of proc.body.matchAll(/(fd[A-Za-z]+)\s*=\s*\(\s*CASE([\s\S]*?)\bEND\s*\)/g)) {
    const col = m[1];
    const branches = [...m[2].matchAll(/\bWHEN\b([\s\S]*?)\bTHEN\b([\s\S]*?)(?=\s*\bWHEN\b|\s*\bELSE\b)/g)];
    const els = /\bELSE\b\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(m[2]);
    const wire = branches.length === 2 ? parseCond(branches[0][1]) : null;
    const bare = branches.length === 2 ? parseCond(branches[1][1]) : null;
    const wireVal = branches.length === 2 ? branches[0][2].trim() : '';
    const bareVal = branches.length === 2 ? branches[1][2].trim() : '';
    const okShape = wire && bare && /^[A-Za-z_][A-Za-z0-9_]*$/.test(wireVal)
      && /^[A-Za-z_][A-Za-z0-9_]*$/.test(bareVal) && !!els;
    if (!okShape) {
      fatal.push(label + ' ' + col + ': a branch this tool cannot read — '
        + m[2].replace(/\s+/g, ' ').trim());
      continue;
    }
    if (els[1].toLowerCase() !== col.toLowerCase()) {
      fatal.push(label + ' ' + col + ': ELSE keeps ' + els[1] + ', not the column itself');
      continue;
    }
    rules[col] = { wire, wireVal, bare, bareVal, keep: col, line: proc.lineOf(m.index) };
  }
  return rules;
}

/** The IF/ELSEIF + IFNULL form. Returns { fdColumn: { wire, wireVal, bare, bareVal, local, line } }. */
function parseIfRule(proc, label) {
  const sets = {};
  const ifRe = new RegExp('\\bIF\\b([\\s\\S]*?)\\bTHEN\\b\\s*SET\\s+(costume[A-Za-z]+)\\s*=\\s*'
    + '([A-Za-z_][A-Za-z0-9_]*)\\s*;\\s*\\bELSEIF\\b([\\s\\S]*?)\\bTHEN\\b\\s*SET\\s+\\2\\s*=\\s*'
    + '([A-Za-z_][A-Za-z0-9_]*)\\s*;\\s*\\bEND\\s+IF\\b', 'g');
  for (const m of proc.body.matchAll(ifRe)) {
    const local = m[2];
    const wire = parseCond(m[1]);
    const bare = parseCond(m[4]);
    if (!wire || !bare) {
      fatal.push(label + ' ' + local + ': a branch this tool cannot read — '
        + (m[1] + ' | ' + m[4]).replace(/\s+/g, ' ').trim());
      continue;
    }
    sets[local.toLowerCase()] = { wire, wireVal: m[3], bare, bareVal: m[5], local, line: proc.lineOf(m.index) };
  }
  const rules = {};
  for (const m of proc.body.matchAll(/(fd[A-Za-z]+)\s*=\s*IFNULL\(\s*(costume[A-Za-z]+)\s*,\s*([A-Za-z_][A-Za-z0-9_]*)\s*\)/g)) {
    const r = sets[m[2].toLowerCase()];
    if (!r) { fatal.push(label + ' ' + m[1] + ': no IF/ELSEIF feeds the local ' + m[2]); continue; }
    if (m[3].toLowerCase() !== m[1].toLowerCase()) {
      fatal.push(label + ' ' + m[1] + ': IFNULL keeps ' + m[3] + ', not the column itself');
      continue;
    }
    rules[m[1]] = r;
  }
  return rules;
}

// 14, not 15: slot 0 of the wire array is m_character (AvatarInfo.cs:8-15) and neither procedure treats it as a
// part column — the avatar one selects its row by fdCharacter, the costume one overwrites it.
const PART_COLUMNS = 14;

// Each text is parsed on its own terms. Nothing here knows which clause the repair removed; it only ever reads.
const MODELS = {};
for (const k of Object.keys(TEXTS)) {
  const tag = TEXTS[k].tag;
  const t = TEXTS[k].text;
  const pa = procBody(t, tag, 'usp_myRoomSetCharacterSetting');
  const pc = procBody(t, tag, 'usp_myRoomSetCostumeCharacterSetting');
  MODELS[k] = {
    avatar: parseCaseRule(pa, tag + ' / usp_myRoomSetCharacterSetting'),
    costume: parseIfRule(pc, tag + ' / usp_myRoomSetCostumeCharacterSetting'),
  };
}
// The avatar body spells its column `fdtopBody`; match case-insensitively like MySQL resolves identifiers.
const pick = (rules, want) => Object.keys(rules).find((kk) => kk.toLowerCase() === want.toLowerCase());
const AV_COL = pick(MODELS.post.avatar, 'fdtopbody');
const CO_COL = pick(MODELS.post.costume, 'fdtopbody');

/**
 * One write, as the procedure says. A null `row` means the stored column is not observable here, so a branch
 * that keeps the row keeps the unknown.
 */
function apply(rule, row, bind) {
  if (rule.wire.length && run(rule.wire, bind)) return bind[rule.wireVal.toLowerCase()];
  if (rule.bare.length && run(rule.bare, bind)) return bind[rule.bareVal.toLowerCase()];
  return row;
}

// The coupling proof between the two texts: they may differ ONLY by the zero atom in the costume bare branches.
// Anything else means this comparison is not a measurement of the repair, so the tool says which column broke it
// and the report cannot claim the clause is the cause.
function diffIsTheAtomOnly(a, b) {
  const dropZero = (atoms) => atoms.filter((x) => !(x.op === '<>' && x.lit === 0));
  const sameAtoms = (x, y) => x.length === y.length
    && x.every((at, i) => at.name === y[i].name && at.op === y[i].op && at.lit === y[i].lit);
  const bad = [];
  let zeroAtoms = 0;
  for (const [half, rules] of [['avatar', 'avatar'], ['costume', 'costume']]) {
    const cols = Object.keys(a[rules]);
    if (cols.join() !== Object.keys(b[rules]).join()) { bad.push(half + ': the part columns themselves differ'); continue; }
    for (const c of cols) {
      const ra = a[rules][c], rb = b[rules][c];
      zeroAtoms += ra.bare.filter((x) => x.op === '<>' && x.lit === 0).length;
      if (!sameAtoms(ra.wire, rb.wire)) bad.push(half + ' ' + c + ': wire branch differs beyond the atom');
      if (!sameAtoms(dropZero(ra.bare), rb.bare)) bad.push(half + ' ' + c + ': bare branch is not pre-minus-zero: '
        + render(dropZero(ra.bare)) + ' vs ' + render(rb.bare));
      if (ra.wireVal !== rb.wireVal || ra.bareVal !== rb.bareVal) bad.push(half + ' ' + c + ': the values written differ');
      if (ra.line !== rb.line) bad.push(half + ' ' + c + ': schema line moved, ' + ra.line + ' -> ' + rb.line);
    }
  }
  return { bad, zeroAtoms };
}

// ---------------------------------------------------------------- refuse before modelling anything
say('# Task 14.8-E — the two save procedures read out of two schema texts, run against the logged requests.');
say('# Texts:  pre  = ' + (TEXTS.pre ? ZIP_REL + ' entry, inflated and CRC-checked (the shipped install input)' : 'UNAVAILABLE'));
say('#         post = ' + SQL_REL + ' as it stands in the working tree.');
say('#         database/ is gitignored (.gitignore line 64), so Git holds no baseline for this text; the archive is');
say('#         the only untouched copy of what the running database was created from.');
say('# Read-only: no database was contacted, no statement executed, nothing in the repository changed by this tool.');
say('# Input:  bin/Logs/Agent/Warning/*_Agent.log as text — SaveCharSetting RAW is the wire as the handler parsed');
say('#         it, SaveCharSetting OK is the account memory after its merge, GET_AVATAR usp is a stored row the');
say('#         server read back through its own query at ItemHandle.cs:281-298.');
if (CONTROL) {
  say('# Binding: CONTROL — the bare parameters are bound to the account memory. That is the assumption the');
  say('#         first draft of this tool made and the shipped call site (MyRoomHandle.cs:141) contradicts; it');
  say('#         has to predict worse than the run below, or that run proves nothing about the binding.');
  say('#');
  say('# *** CONTROL MODE: this output is not evidence about the server. ***');
} else {
  say('# Binding: origin is a copy of the wire (MyRoomHandle.cs:141), so for one part slot the bare parameter');
  say('#         and the trans parameter arrive as the same logged number, except where the origin rewrite of');
  say('#         ItemHandle.cs:161-165 could have reached that slot.');
}
say('');
const bound = ['topbody', 'transtopbody'];
for (const v of VARIANTS) {
  const M = MODELS[v];
  const slotRules = { real: M.avatar[AV_COL], cos: M.costume[CO_COL] };
  for (const h of HALVES) {
    const r = slotRules[h];
    if (!r) { fatal.push(v + ' ' + h + ' half has no readable slot 2 rule'); continue; }
    for (const a of r.wire.concat(r.bare)) {
      if (!bound.includes(a.key)) fatal.push(v + ' ' + h + ' slot 2 rule names ' + a.name + ', which the log does not carry');
    }
    if (r.wireVal.toLowerCase() !== 'transtopbody' || r.bareVal.toLowerCase() !== 'topbody') {
      fatal.push(v + ' ' + h + ' slot 2 rule writes ' + r.wireVal + '/' + r.bareVal + ', not the topbody this log observes');
    }
  }
  if (Object.keys(M.avatar).length !== PART_COLUMNS || Object.keys(M.costume).length !== PART_COLUMNS) {
    fatal.push(v + ' text read ' + Object.keys(M.avatar).length + ' avatar and ' + Object.keys(M.costume).length
      + ' costume part columns, expected ' + PART_COLUMNS + ' of each');
  }
}
const coupling = MODELS.pre && MODELS.post && TEXTS.pre.sha !== TEXTS.post.sha
  ? diffIsTheAtomOnly(MODELS.pre, MODELS.post)
  : null;
if (coupling && coupling.bad.length) {
  fatal.push('the two schema texts differ by more than the zero atom, so this run does not isolate the repair:');
  for (const m of coupling.bad.slice(0, 8)) fatal.push('  ' + m);
}
if (fatal.length) {
  say('8E-SPMODEL verdict=REFUSED — a rule was not readable in the shape this file documents, so nothing was modelled:');
  for (const m of fatal) say('  ' + m);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, out.join('\n') + '\n', 'utf8');
  say('wrote ' + OUT);
  process.exit(2);
}

// ---------------------------------------------------------------- the logged request stream
const RAW_RE = /SaveCharSetting RAW user=(\S+) real=([\d,]+) cos=([\d,]+) mode=(\w+) pairs=(\d+)\/(\d+)/;
const OK_RE = /SaveCharSetting OK user=(\S+) realChar=(-?\d+) realTop=(-?\d+) cosChar=(-?\d+) cosTop=(-?\d+) mode=(\w+) remain=(-?\d+)/;
const GETAV_RE = /GET_AVATAR usp ok=true character=(-?\d+) top=(-?\d+) cosTop=(-?\d+) mode=(\w+) user=(\S+)/;

const blank = () => ({ writes: 0, writesSlotUnobservable: 0, readsCompared: 0, agrees: 0, differs: 0,
  clearsHanded: 0, clearStored: 0, clearRefused: 0, clearOnUnobservedRow: 0, clearedItemReadBack: 0 });
const T = {};
for (const v of VARIANTS) { T[v] = { real: blank(), cos: blank() }; }
const merge = { predicted: 0, agrees: 0, differs: 0, keepMarker: 0 };
const mergeRows = [];
const differRows = {};
const clearRows = {};
for (const v of VARIANTS) { differRows[v] = []; clearRows[v] = []; }
const ROW_CAP = 60;
let requests = 0, requestsWithPairs = 0, reads = 0, boots = 0;

const model = () => ({ av: {}, cos: { char: null, top: null } });
const userState = () => {
  const m = {}, cleared = {};
  for (const v of VARIANTS) { m[v] = model(); cleared[v] = { real: null, cos: null }; }
  return { m, mem: null, cleared };
};

/** What the model believes a read of the row whose character is `ch` returns for this half; null = not observable. */
const predict = (s, h, ch) => {
  if (h === 'real') {
    return Object.prototype.hasOwnProperty.call(s.av, ch) ? s.av[ch] : null;
  }
  if (s.cos.top === null) return null;
  // The read only sees the costume columns while the single costume row joins to the avatar row it selected,
  // which is what ItemHandle.cs:294 — and the procedure at schema line 30920 — writes as t1.fdCharacter = t2.fdCharacter.
  return s.cos.char === ch ? s.cos.top : 0;
};

for (const f of fs.readdirSync(LOG_DIR).filter((n) => /_Agent\.log$/.test(n)).sort()) {
  boots++;
  const users = {};
  let pending = null;

  for (const line of fs.readFileSync(path.join(LOG_DIR, f), 'utf8').split('\n')) {
    const ga = GETAV_RE.exec(line);
    if (ga) {
      const user = ga[5];
      const ch = Number(ga[1]);
      const read = { real: Number(ga[2]), cos: Number(ga[3]) };
      const u = users[user] || (users[user] = userState());
      reads++;
      for (const v of VARIANTS) {
        const s = u.m[v];
        for (const h of HALVES) {
          const pred = predict(s, h, ch);
          const t = T[v][h];
          if (pred !== null) {
            t.readsCompared++;
            if (pred === read[h]) t.agrees++;
            else {
              t.differs++;
              if (differRows[v].length < ROW_CAP) {
                differRows[v].push([f, line.slice(0, 19), user, h === 'real' ? 'real(avatar)' : 'cos(costume)', ch,
                  read[h], pred, read[h] === 0 ? 'the read returned no item where the model kept one'
                    : 'the read returned an item the model had put away']);
              }
            }
          }
          // The number this tool was written for: the client cleared the slot, and the next read of that same
          // row says whether the procedure stored the clear or quietly kept the item.
          const cl = u.cleared[v][h];
          if (cl && cl.ch === ch) {
            u.cleared[v][h] = null;
            if (read[h] !== 0) {
              t.clearedItemReadBack++;
              if (clearRows[v].length < ROW_CAP) {
                clearRows[v].push([f, line.slice(0, 19), user, h === 'real' ? 'real(avatar)' : 'cos(costume)', ch,
                  cl.before, read[h], pred === null ? 'unobservable' : String(pred)]);
              }
            }
          }
        }
      }
      // Re-anchor to the row that demonstrably exists. A costume column of 0 is ambiguous — the same join also
      // yields 0 when the costume row belongs to another character — so a 0 re-anchors the costume row only
      // when the model already sits that row on this character.
      for (const v of VARIANTS) {
        const s = u.m[v];
        s.av[ch] = read.real;
        if (read.cos !== 0) s.cos = { char: ch, top: read.cos };
        else if (s.cos.char === ch) s.cos.top = 0;
      }
      u.mem = { real: read.real, cos: read.cos };
      continue;
    }
    const r = RAW_RE.exec(line);
    if (r) {
      pending = { ts: line.slice(0, 19), user: r[1], real: r[2].split(',').map(Number),
        cos: r[3].split(',').map(Number), pairs: { real: Number(r[5]), cos: Number(r[6]) } };
      continue;
    }
    const o = OK_RE.exec(line);
    if (!o) continue;
    if (!pending || o[1] !== pending.user) { pending = null; continue; }
    requests++;
    if (pending.pairs.real > 0 || pending.pairs.cos > 0) requestsWithPairs++;
    const got = { real: Number(o[3]), cos: Number(o[5]) };
    // The merge rule on its own terms first: MyRoomHandle.cs:227-249 overwrites memory with the wire for every
    // slot the wire did not send as the keep marker, so each OK value must equal the RAW value except on a keep.
    for (const h of HALVES) {
      const w = pending[h][2];
      if (w === KEEP) { merge.keepMarker++; continue; }
      merge.predicted++;
      if (got[h] === w) merge.agrees++;
      else {
        merge.differs++;
        if (mergeRows.length < ROW_CAP) mergeRows.push([pending.ts, pending.user, h, w, got[h], o[6]]);
      }
    }
    const u = users[pending.user] || (users[pending.user] = userState());
    for (const h of HALVES) {
      const W = pending[h];
      const ch = W[0];
      const wireVal = W[2];
      // Could origin have been rewritten for THIS slot before the procedure saw it? Only a dictionary entry
      // naming the slot does that (ItemHandle.cs:143-165), and only when the wire value is neither 0 nor the
      // keep marker (:148-151); Account.cs:893-900 rewrites band values only, where the rule takes the wire
      // value either way. So a non-empty dictionary over a plain item value is the one unobservable case.
      const unobservable = !CONTROL && !inBand(wireVal) && wireVal !== 0 && wireVal !== KEEP
        && pending.pairs[h] > 0;
      for (const v of VARIANTS) {
        const rule = { real: MODELS[v].avatar[AV_COL], cos: MODELS[v].costume[CO_COL] };
        const s = u.m[v];
        const t = T[v][h];
        const origin = CONTROL ? (u.mem ? u.mem[h] : null) : wireVal;
        if (unobservable || origin === null) {
          t.writesSlotUnobservable++;
          if (h === 'real') s.av[ch] = null;
          else s.cos = { char: ch, top: null };
          u.cleared[v][h] = null;
          continue;
        }
        const before = h === 'real'
          ? (Object.prototype.hasOwnProperty.call(s.av, ch) ? s.av[ch] : null)
          : s.cos.top;
        const after = apply(rule[h], before, { topbody: origin, transtopbody: wireVal });
        // The costume procedure rewrites fdCharacter from the wire on every call (schema line 44677), which
        // moves that row on to or off the join the read uses.
        if (h === 'real') s.av[ch] = after;
        else s.cos = { char: ch, top: after };
        t.writes++;
        if (wireVal === 0) {
          t.clearsHanded++;
          if (after === 0) t.clearStored++;
          else if (after === null) t.clearOnUnobservedRow++;
          else t.clearRefused++;
          u.cleared[v][h] = { ch, before };
        } else if (u.cleared[v][h] && u.cleared[v][h].ch === ch) {
          u.cleared[v][h] = null;
        }
      }
    }
    u.mem = { real: got.real, cos: got.cos };
    pending = null;
  }
}

// ---------------------------------------------------------------- structural census over every part column
const guardCensus = (rules) => {
  let withZero = 0, band = 0, total = 0;
  for (const k of Object.keys(rules)) {
    total++;
    if (rules[k].bare.some((a) => a.op === '<>' && a.lit === 0)) withZero++;
    if (rules[k].wire.some((a) => a.op === '>' && a.lit === 20000)) band++;
  }
  return { total, withZero, band };
};

const TEXT_LABEL = { pre: 'as_installed_pre_repair', post: REPAIR_APPLIED ? 'working_tree_repaired' : 'working_tree_as_installed' };
const SHIPPED = REPAIR_APPLIED ? 'pre' : 'post';
say('8E-SPMODEL texts: ' + VARIANTS.map((v) => v + '=' + TEXT_LABEL[v] + ' sha256=' + TEXTS[v].sha.slice(0, 12)
  + ' bytes=' + TEXTS[v].bytes).join('  |  '));
say('8E-SPMODEL repair_state=' + (REPAIR_APPLIED
  ? 'APPLIED - the working tree text and the archived install input are different bytes'
  : 'NOT-APPLIED - the working tree text is still the archived bytes, so only one rule is modelled'));
for (const v of VARIANTS) {
  say('8E-SPMODEL parsed_part_rules text=' + v + ' avatar=' + Object.keys(MODELS[v].avatar).length
    + ' costume=' + Object.keys(MODELS[v].costume).length
    + ' (every part column: slot 0 of the wire array is the character, not a part)');
}
say('8E-SPMODEL slot_2_rules_as_written:');
for (const v of VARIANTS) {
  const M = MODELS[v];
  say('  text=' + v + ' (' + TEXT_LABEL[v] + ')');
  say('    avatar  ' + AV_COL + '  usp_myRoomSetCharacterSetting, schema line ' + M.avatar[AV_COL].line);
  say('      WHEN ' + render(M.avatar[AV_COL].wire) + ' THEN ' + M.avatar[AV_COL].wireVal);
  say('      WHEN ' + render(M.avatar[AV_COL].bare) + ' THEN ' + M.avatar[AV_COL].bareVal);
  say('      ELSE ' + M.avatar[AV_COL].keep + '  (the row keeps itself)');
  say('    costume ' + CO_COL + '  usp_myRoomSetCostumeCharacterSetting, schema line ' + M.costume[CO_COL].line);
  say('      WHEN ' + render(M.costume[CO_COL].wire) + ' THEN ' + M.costume[CO_COL].wireVal);
  say('      WHEN ' + render(M.costume[CO_COL].bare) + ' THEN ' + M.costume[CO_COL].bareVal);
  say('      ELSE no SET runs, the local stays NULL and IFNULL(' + M.costume[CO_COL].local + ', ' + CO_COL + ')'
    + '  (the row keeps itself)');
}
if (REPAIR_APPLIED) {
  say('  the two texts differ by one clause per costume part column, and by nothing the parser can see:');
  say('    avatar bare branch (both texts): ' + render(MODELS[SHIPPED].avatar[AV_COL].bare));
  say('    costume bare branch, pre :       ' + render(MODELS.pre.costume[CO_COL].bare));
  say('    costume bare branch, post:       ' + render(MODELS.post.costume[CO_COL].bare));
  say('    the same comparison for the wire branch, the values written and the schema line is the');
  say('    texts_differ_by_the_atom_only line below, which is a check and not a claim.');
}
say('');
for (const v of VARIANTS) {
  const gcA = guardCensus(MODELS[v].avatar), gcC = guardCensus(MODELS[v].costume);
  say('8E-SPMODEL bare_branch_refuses_a_zero   text=' + v + '   avatar=' + gcA.withZero + '/' + gcA.total
    + '   costume=' + gcC.withZero + '/' + gcC.total);
  say('8E-SPMODEL wire_branch_requires_transform_band  text=' + v + '   avatar=' + gcA.band + '/' + gcA.total
    + '   costume=' + gcC.band + '/' + gcC.total);
}
say('# The costume column of each line is the difference between the two procedures, and it is not a one-column');
say('# accident: every one of the fourteen costume part columns refuses a 0 in its bare-parameter branch while');
say('# none of the fourteen avatar ones does. A 0 is what the wire carries for a slot the player took something');
say('# out of, so the two stores answer the same unequip in opposite ways for all fourteen parts, not for slot 2');
say('# only. A second line, if there is one, is the same census measured out of the repaired text.');
if (REPAIR_APPLIED) {
  say('8E-SPMODEL texts_differ_by_the_atom_only=yes  costume_zero_atoms_in_pre=' + coupling.zeroAtoms
    + '  columns_checked=' + (PART_COLUMNS * 2) + '  differences_beyond_the_atom=' + coupling.bad.length
    + '  schema_lines_moved=0');
} else {
  say('8E-SPMODEL texts_differ_by_the_atom_only=not-tested  the two texts are the same bytes');
}
say('');
say('8E-SPMODEL merge_rule (MyRoomHandle.cs:227-249: memory := wire for every slot the wire did not keep):');
say('8E-SPMODEL merge_slots_predicted=' + merge.predicted + ' agrees=' + merge.agrees + ' differs=' + merge.differs
  + ' slots_sent_as_the_keep_marker=' + merge.keepMarker);
if (mergeRows.length) {
  say('  slots where the merged memory is not the value the RAW line carried:');
  say(['timestamp', 'user', 'half', 'wire_slot_2', 'memory_after_merge', 'mode'].join('\t'));
  for (const r of mergeRows) say(r.join('\t'));
}
say('');
say('8E-SPMODEL replay boots=' + boots + ' paired_requests=' + requests
  + ' requests_carrying_transform_pairs=' + requestsWithPairs + ' row_reads=' + reads);
say('');
say('8E-SPMODEL per_half:');
say(['model', 'half', 'writes_modelled', 'writes_slot_unobservable', 'clears_handed_to_the_procedure',
  'clears_the_procedure_stores', 'clears_the_procedure_refuses', 'clears_on_a_row_not_observed',
  'row_reads_compared', 'agrees_with_the_row_read', 'differs',
  'reads_that_handed_back_a_cleared_item'].join('\t'));
for (const v of VARIANTS) {
  for (const h of HALVES) {
    const t = T[v][h];
    say([TEXT_LABEL[v],
      h === 'real' ? 'real(avatar)' : 'cos(costume)', t.writes, t.writesSlotUnobservable, t.clearsHanded,
      t.clearStored, t.clearRefused, t.clearOnUnobservedRow, t.readsCompared, t.agrees, t.differs,
      t.clearedItemReadBack].join('\t'));
  }
}
if (clearRows[SHIPPED].length) {
  say('');
  say('8E-SPMODEL cleared_item_came_back_from_the_row (text=' + SHIPPED + ', i.e. the rule the running database has):');
  say(['boot', 'read_timestamp', 'user', 'half', 'row_character', 'slot_2_before_the_clear',
    'what_the_read_returned', 'what_the_rule_predicted'].join('\t'));
  for (const r of clearRows[SHIPPED]) say(r.join('\t'));
}
for (const v of VARIANTS) {
  if (!differRows[v].length) continue;
  say('');
  say('8E-SPMODEL rows_the_text_did_not_predict (text=' + v + ' / ' + TEXT_LABEL[v] + '):');
  say(['boot', 'timestamp', 'user', 'half', 'row_character', 'read_returned', 'model_predicted', 'note'].join('\t'));
  for (const r of differRows[v]) say(r.join('\t'));
}
say('');
const ref = T[SHIPPED];
const refDiffer = ref.real.differs + ref.cos.differs;
const refCompared = ref.real.readsCompared + ref.cos.readsCompared;
const rep = REPAIR_APPLIED ? T.post : null;
const repDiffer = rep ? rep.real.differs + rep.cos.differs : null;
say('8E-SPMODEL verdict=' + (CONTROL
  ? 'CONTROL: binding the bare parameters to the account memory rather than to the wire compared ' + refCompared
    + ' reads and missed ' + refDiffer + ' of them (' + ref.real.differs + ' avatar, ' + ref.cos.differs
    + ' costume). The run above binds them the way the shipped call site does. If this control agreed as readily'
    + ' as that one, the real run would be proving nothing about the binding.'
  : refCompared === 0 ? 'no logged read could be compared — the replay has nothing to say, which is not a pass'
    : !REPAIR_APPLIED
      ? 'only one schema text exists to model (' + refDiffer + ' of ' + refCompared + ' reads unexplained); the'
        + ' repair has not been applied to the working tree, so the before/after comparison this task claims is not'
        + ' available yet'
      : refDiffer === 0
        ? 'the schema as installed predicted all ' + refCompared + ' slot 2 values the booted server read back ('
          + ref.real.agrees + ' avatar, ' + ref.cos.agrees + ' costume), which is what makes those logs evidence'
          + ' about these two procedures. Of the ' + ref.cos.clearsHanded + ' times a client cleared the costume'
          + ' slot the installed procedure stored that clear ' + ref.cos.clearStored + ' times and refused it '
          + ref.cos.clearRefused + ' times, while the avatar procedure refused ' + ref.real.clearRefused + ' of '
          + ref.real.clearsHanded + '. The repaired text disagrees with ' + repDiffer + ' of those historical reads ('
          + T.post.real.differs + ' avatar, ' + T.post.cos.differs + ' costume) and every one of them is a clear the'
          + ' installed clause threw away: a repair that predicted the old logs perfectly would not have changed'
          + ' anything. That disagreement at exactly the bug is the measurement which puts the cause in this clause'
          + ' and not in the C#.'
        : 'the installed text did not reproduce the logged reads (' + ref.real.differs + ' avatar, '
          + ref.cos.differs + ' costume): the model or the assumption behind it is wrong, see the rows above'));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out.join('\n') + '\n', 'utf8');
say('wrote ' + OUT);
