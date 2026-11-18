// Task 14.8-E section 4 - the one-clause repair of the proven root cause of Bug A, applied to the repository's
// own schema text and mirrored out as a reviewable script for a database that already exists.
//
// What was proven, and by what:
//   tools/task14_8e_sp_persistence_model.js reads the two save procedures out of
//   database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql as TEXT, binds their parameters the way
//   MyRoomHandle.cs binds them, and replays them against the stored rows the Owner's own booted server read back.
//   The rule as written predicted all 127 of those reads. Of the 99 times the client cleared a costume slot the
//   costume procedure stored that clear 0 times; the avatar procedure refused 0 of its 32. The whole difference
//   between the two procedures is one atom, `<> 0`, present in 14 costume part rules and in 0 avatar part rules.
//
// Why 0 means "cleared" and not "keep", from the schema itself rather than from this increment's opinion:
//   - the read path is `IFNULL(<column>,0)` in ItemHandle.cs:281-298, so a 0 in a costume column is already read
//     back as "nothing worn in that slot";
//   - usp_checkMyCostumeSetting, the shipped ownership repair, writes 0 into those same columns to clear them.
//   A save procedure that refuses 0 cannot store the unequip the client asked for, and contradicts both.
//
// THIS TOOL TOUCHES ONE FILE: the repository's starter schema text. It never connects to a database and never
// executes a statement. The generated .sql next to its evidence file is a proposal the Owner applies by hand to
// a database that already exists; running it is not something this task is allowed to do.
//
// Modes:
//   (no argument)   report only: what the pattern matches, where, and what the repair would change.
//   --apply         write the repaired text. Refuses unless every invariant below holds. Re-running it once the
//                   repair is in place is a no-op that exits 0, because the target state is what was asked for.
//   --check-target  assert the file already holds the repaired text, byte-for-byte. Green only in that state;
//                   the acceptance runner uses this instead of --apply so a passing run never writes.
//   --emit-sql      also write the reviewable, unapplied replacement script for an existing database.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const repo = path.resolve(__dirname, '..');
const SQL_REL = 'database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql';
const SQL = path.join(repo, SQL_REL);
// The install input this dump was unpacked from, still sitting beside it. `database/` is gitignored
// (.gitignore line 64, "a 104 MB install input with table data, not source"), so Git holds no baseline for the
// procedure text at all. This archive is the only untouched copy of the original, and it is what the CRC below
// is compared against.
const ZIP_REL = 'database/tr_game_db_starter_20261012.zip';
const ZIP = path.join(repo, ZIP_REL);
const OUT_TXT = path.join(repo, 'reports/Task14/evidence/Task14_8e_costume_zero_repair_measured.txt');
const OUT_SQL = path.join(repo, 'reports/Task14/evidence/Task14_8e_costume_clear_repair.sql');
const APPLY = process.argv.includes('--apply');
const CHECK = process.argv.includes('--check-target');
const EMIT = process.argv.includes('--emit-sql');

const PROC = 'usp_myRoomSetCostumeCharacterSetting';
const AVA_PROC = 'usp_myRoomSetCharacterSetting';
// The exact atom, as it is written in the schema text: a bare parameter tested against the keep marker and then
// against 0, before the THEN. The same name must appear on both sides, so no other two-condition rule can match.
const ATOM = /\b([A-Za-z][A-Za-z0-9_]*) <> 65535 AND \1 <> 0 THEN\b/g;

const L = [];
const say = (s) => { L.push(s); console.log(s); };
const shaBuf = (b) => crypto.createHash('sha256').update(b).digest('hex');
const sha = (s) => shaBuf(Buffer.from(s, 'utf8'));

const beforeBuf = fs.readFileSync(SQL);
// Every length this tool compares is a byte length, taken from the Buffer. The decoded string is only the
// carrier: the dump holds 45 million high bytes and 52 literal U+FFFD characters, so the tool re-encodes and
// demands that the bytes come back identical before it trusts any slice it takes out of that string.
const roundTrip = shaBuf(Buffer.from(beforeBuf.toString('utf8'), 'utf8')) === shaBuf(beforeBuf);
const before = beforeBuf.toString('utf8');
const beforeLines = before.split('\n');
const crc = (b) => ((zlib.crc32(b, 0) >>> 0).toString(16).padStart(8, '0'));

// ---- locate the procedure block by text, never by a remembered line number
function procBlock(text, name) {
  const head = 'PROCEDURE `' + name + '`(';
  const i = text.indexOf(head);
  if (i < 0) throw new Error('procedure not found in the schema text: ' + name);
  const after = text.slice(i + head.length);
  const nxt = after.indexOf('CREATE DEFINER');
  const j = nxt < 0 ? text.length : i + head.length + nxt;
  return { start: i, end: j, body: text.slice(i, j) };
}
const cos = procBlock(before, PROC);
const ava = procBlock(before, AVA_PROC);

function firstLineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}
say('# Task 14.8-E section 4 - the costume clear-marker repair. Mode: '
  + (CHECK ? 'check-target (asserts the repaired text is in place, writes nothing)'
    : APPLY ? 'apply (may write the repository schema text)' : 'report (writes nothing to the schema text)') + '.');
say('# Generated by: node tools/task14_8e_costume_zero_repair.js' + (CHECK ? ' --check-target' : '')
  + (APPLY ? ' --apply' : '') + (EMIT ? ' --emit-sql' : '') + '   (run ' + new Date().toISOString() + ')');
say('# Read-only against the database: no connection, no statement, no production data. The only file this tool');
say('# can write inside the repository is ' + SQL_REL + ', and only in --apply mode.');
say('');

// ---- which text is being repaired, and how a reader can tell it is the shipped one
function zipEntries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('no zip end-of-central-directory record in ' + ZIP_REL);
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const list = [];
  for (let k = 0; k < count; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('central directory entry ' + k + ' is not a signature');
    const method = buf.readUInt16LE(p + 10);
    const crc32 = buf.readUInt32LE(p + 16);
    const comp = buf.readUInt32LE(p + 20);
    const raw = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const dosDate = buf.readUInt16LE(p + 14);
    const dosTime = buf.readUInt16LE(p + 12);
    list.push({
      name: buf.toString('latin1', p + 46, p + 46 + nameLen),
      method, crc32, comp, raw,
      local: buf.readUInt32LE(p + 42),
      stamp: String(1980 + ((dosDate >> 9) & 0x7f)) + '-' + String((dosDate >> 5) & 0x0f).padStart(2, '0')
        + '-' + String(dosDate & 0x1f).padStart(2, '0') + ' ' + String((dosTime >> 11) & 0x1f).padStart(2, '0')
        + ':' + String((dosTime >> 5) & 0x3f).padStart(2, '0'),
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return list;
}
function zipEntryBytes(buf, entry) {
  if (buf.readUInt32LE(entry.local) !== 0x04034b50) throw new Error('no local file header for ' + entry.name);
  const nameLen = buf.readUInt16LE(entry.local + 26);
  const extraLen = buf.readUInt16LE(entry.local + 28);
  const start = entry.local + 30 + nameLen + extraLen;
  if (entry.method !== 8 && entry.method !== 0) throw new Error('unsupported zip method ' + entry.method);
  const packed = buf.slice(start, start + entry.comp);
  const raw = entry.method === 8 ? zlib.inflateRawSync(packed) : packed;
  if (raw.length !== entry.raw) {
    throw new Error('zip entry ' + entry.name + ' inflated to ' + raw.length + ' bytes; its directory record says ' + entry.raw);
  }
  if (crc(raw) !== (entry.crc32 >>> 0).toString(16).padStart(8, '0')) {
    throw new Error('zip entry ' + entry.name + ' does not match the CRC in its own directory record');
  }
  return raw;
}
const zipBuf = fs.readFileSync(ZIP);
const zipList = zipEntries(zipBuf);
const zipEntry = zipList.find((e) => e.name.replace(/\\/g, '/').endsWith(path.basename(SQL)));
const st = fs.statSync(SQL);
if (!zipEntry) {
  say('untouched_copy\tNOT FOUND in ' + ZIP_REL + '. Without the archive this repair would be irreversible and its');
  say('\tbaseline unknowable, so it refuses to run at all. Re-establish the shipped install input first.');
  fs.writeFileSync(OUT_TXT, L.join('\n') + '\n');
  process.exit(1);
}
const shipBuf = zipEntryBytes(zipBuf, zipEntry);
const shipText = shipBuf.toString('utf8');
const shipLines = shipText.split('\n');

// ---- the transform, defined against the shipped archive text and not against whatever happens to be on disk.
// Running it on the archive gives the one and only target text; the disk is then measured against both ends.
function plan(text, lines) {
  const c = procBlock(text, PROC);
  const one = new RegExp(ATOM.source);
  const lineNos = [];
  for (let n = firstLineOf(text, c.start); n <= firstLineOf(text, c.end - 1); n++) {
    if (one.test(lines[n - 1])) lineNos.push(n);
  }
  const steps = lineNos.map((n) => {
    const src = lines[n - 1];
    const ms = [...src.matchAll(new RegExp(ATOM.source, 'g'))];
    if (ms.length !== 1) throw new Error('expected exactly one atom on line ' + n + ', found ' + ms.length);
    const m = ms[0];
    const name = m[1];
    const head = name + ' <> 65535';
    const tail = ' THEN';
    const removedText = src.slice(m.index + head.length, m.index + m[0].length - tail.length);
    const dst = src.slice(0, m.index) + head + tail + src.slice(m.index + m[0].length);
    if (removedText !== ' AND ' + name + ' <> 0') {
      throw new Error('line ' + n + ': expected to remove the clause " AND ' + name + ' <> 0", measured "' + removedText + '"');
    }
    if (head + removedText + tail !== m[0]) throw new Error('line ' + n + ': the atom did not split into head/removed/tail');
    return { n, src, dst, name, removedText };
  });
  const out = lines.slice();
  steps.forEach((s) => { out[s.n - 1] = s.dst; });
  return { block: c, lineNos, steps, out, buf: Buffer.from(out.join('\n'), 'utf8') };
}
const P = plan(shipText, shipLines);
const shipCos = procBlock(shipText, PROC);
const shipAva = procBlock(shipText, AVA_PROC);
const shipAllMatches = shipText.match(new RegExp(ATOM.source, 'g')) || [];
const shipCosMatches = shipCos.body.match(new RegExp(ATOM.source, 'g')) || [];
const shipAvaMatches = shipAva.body.match(new RegExp(ATOM.source, 'g')) || [];
const removedTotal = P.steps.reduce((s, r) => s + r.removedText.length, 0);
const shipBytes = shipBuf.length;
const repairedBytes = P.buf.length;
const roundTripShip = shaBuf(Buffer.from(shipText, 'utf8')) === shaBuf(shipBuf);

// ---- what the repository actually holds right now, measured against the two ends of the transform
const state = beforeBuf.equals(shipBuf) ? 'pre-repair (byte-identical to the shipped archive entry)'
  : beforeBuf.equals(P.buf) ? 'post-repair (byte-identical to the shipped entry under this tool transform)'
    : 'UNRECOGNISED (neither the shipped entry nor its repair, byte-for-byte)';
const wtAllMatches = before.match(new RegExp(ATOM.source, 'g')) || [];
const wtCosMatches = cos.body.match(new RegExp(ATOM.source, 'g')) || [];
const wtAvaMatches = ava.body.match(new RegExp(ATOM.source, 'g')) || [];
const shipVsWtLineNos = [];
for (let n = 0; n < shipLines.length && n < beforeLines.length; n++) {
  if (shipLines[n] !== beforeLines[n]) shipVsWtLineNos.push(n + 1);
}

say('## the text under repair');
say('file\t' + SQL_REL);
say('bytes\t' + beforeBuf.length + '\tlines\t' + beforeLines.length + '\tmtime\t' + st.mtime.toISOString());
say('sha256_working_tree\t' + shaBuf(beforeBuf));
say('crc32_working_tree\t0x' + crc(beforeBuf));
say('git_status\tuntracked-and-ignored: ' + path.relative(repo, path.dirname(SQL)).replace(/\\/g, '/') + '/ is in');
say('\t.gitignore (line 64), so Git holds no baseline for this procedure text at all. It is an install input,');
say('\tnot a source file under version control, and the archive beside it is the only untouched shipped copy.');
say('shipped_authority\t' + ZIP_REL + ' entry "' + zipEntry.name + '" method=' + zipEntry.method
  + ' stored_bytes=' + zipEntry.comp + ' raw_bytes=' + zipEntry.raw + ' crc32=0x'
  + (zipEntry.crc32 >>> 0).toString(16).padStart(8, '0') + ' stamped ' + zipEntry.stamp);
say('shipped_text\tsha256=' + shaBuf(shipBuf) + ' crc32=0x' + crc(shipBuf) + ' bytes=' + shipBytes);
say('repaired_target\tsha256=' + shaBuf(P.buf) + ' bytes=' + repairedBytes + ' (the shipped text, minus the 14 clauses)');
say('state_of_the_file_on_disk\t' + state);
say('utf8_decode_roundtrip_lossless\tworking_tree=' + roundTrip + ' shipped_text=' + roundTripShip);
say('');
say('## scope of the change');
say('procedure_under_repair\t' + PROC + '\tbodies lines ' + firstLineOf(shipText, shipCos.start) + '-' + firstLineOf(shipText, shipCos.end - 1));
say('comparator_procedure\t' + AVA_PROC + '\tbodies lines ' + firstLineOf(shipText, shipAva.start) + '-' + firstLineOf(shipText, shipAva.end - 1));
say('the_atom_removed\t\t`AND <bare parameter> <> 0` between the <> 65535 keep test and the THEN');
say('');

say('## how far the atom reaches');
say('\tshipped archive entry\tfile on disk (after any apply)');
say('file-wide_occurrences\t' + String(shipAllMatches.length).padStart(20) + '\t' + wtAllMatches.length);
say('inside_the_costume_procedure\t' + String(shipCosMatches.length).padStart(20) + '\t' + wtCosMatches.length);
say('inside_the_avatar_procedure\t' + String(shipAvaMatches.length).padStart(20) + '\t' + wtAvaMatches.length
  + '   (that asymmetry is the bug, measured by tools/task14_8e_sp_persistence_model.js)');
say('');
say('## the ' + P.lineNos.length + ' shipped lines, before');
P.lineNos.forEach((n) => say(String(n).padStart(6) + '  ' + shipLines[n - 1].trim()));
say('');

say('## the same lines, after');
P.steps.forEach((r) => say(String(r.n).padStart(6) + '  ' + r.dst.trim()));
say('');

// Invariants, checked before anything is written. The first block is about the transform, which is always the
// same text no matter what the working tree holds; the second is about the file on disk right now.
const repairedText = P.out.join('\n');
const repCos = procBlock(repairedText, PROC);
const repAva = procBlock(repairedText, AVA_PROC);
const invT = [];
invT.push(['in the shipped text the atom occurs 14 times, all inside the costume procedure and none in the avatar one',
  shipAllMatches.length === 14 && shipCosMatches.length === 14 && shipAvaMatches.length === 0]);
invT.push(['one repair per costume part rule, and the shipped text has 14 of them', P.steps.length === 14 && P.lineNos.length === 14]);
invT.push(['the bytes the repair removes equal the bytes the shipped text shrinks by', shipBytes - repairedBytes === removedTotal]);
invT.push(['the repair leaves the line count unchanged', shipLines.length === P.out.length]);
invT.push(['no atom remains anywhere in the repaired text', !new RegExp(ATOM.source).test(repairedText)]);
invT.push(['the repair does not touch the avatar procedure text', repAva.body === shipAva.body]);
invT.push(['the costume procedure still starts and the next statement still follows it at the same place',
  repCos.start === shipCos.start && repCos.end - shipCos.end === -removedTotal]);
invT.push(['the whole prefix before the costume procedure and the whole suffix after it are byte-identical between'
  + ' the shipped text and the repaired text',
  shipText.slice(0, shipCos.start) === repairedText.slice(0, repCos.start)
  && shipText.slice(shipCos.end) === repairedText.slice(repCos.end)]);
invT.push(['the repair text re-encodes to the bytes the tool would write', shaBuf(Buffer.from(repairedText, 'utf8')) === shaBuf(P.buf)]);
invT.push(['decoding and re-encoding both texts as UTF-8 is lossless, so no byte outside the 14 clauses can drift',
  roundTrip && roundTripShip]);
const invD = [];
invD.push(['the file on disk is the shipped entry or that entry under this transform, byte-for-byte, and nothing else',
  state.indexOf('UNRECOGNISED') !== 0]);
invD.push(['the file on disk holds either all 14 atoms or none, never a partial edit',
  wtCosMatches.length === 14 || wtCosMatches.length === 0]);
invD.push(['every line where the file on disk differs from the shipped entry is one of the 14 cited rules',
  shipLines.length === beforeLines.length && shipVsWtLineNos.every((n) => P.lineNos.indexOf(n) >= 0)]);
say('## what the repair removes from each of the ' + P.steps.length + ' shipped lines');
say('removed_clause_form\t" AND <bare> <> 0"   where <bare> is that line own parameter name');
say('total_bytes_removed\t' + removedTotal + '\tshipped_bytes=' + shipBytes + '\trepaired_bytes=' + repairedBytes);
P.steps.forEach((r) => say(String(r.n).padStart(6) + '  -' + r.removedText));
say('');
say('## invariants of the transform (measured out of the archive, independent of the working tree)');
invT.forEach(([k, v]) => say((v ? 'ok   ' : 'FAIL ') + k));
say('## invariants of the file on disk right now');
invD.forEach(([k, v]) => say((v ? 'ok   ' : 'FAIL ') + k));
say('');

const inv = invT.concat(invD);

if (CHECK) {
  if (state.indexOf('post-repair') === 0 && inv.every(([, v]) => v)) {
    say('mode=check-target  PASS: ' + SQL_REL + ' is, byte-for-byte, the shipped install input with exactly the 14');
    say('cited clauses removed and nothing else different. sha256=' + shaBuf(beforeBuf));
    fs.writeFileSync(OUT_TXT, L.join('\n') + '\n');
    process.exit(0);
  }
  say('mode=check-target  FAIL: state=' + state);
  inv.filter(([, v]) => !v).forEach(([k]) => say('  failing invariant: ' + k));
  fs.writeFileSync(OUT_TXT, L.join('\n') + '\n');
  process.exit(1);
}

if (!APPLY) {
  say('mode=report  nothing written to ' + SQL_REL);
  say('sha256_working_tree=' + shaBuf(beforeBuf));
  say('sha256_target       =' + shaBuf(P.buf));
  say('would_change=' + (state.indexOf('pre-repair') === 0 ? 'yes, the 14 cited clauses' : 'no, the file is already the target text'));
} else {
  if (state.indexOf('UNRECOGNISED') === 0) {
    say('REFUSED: the file on disk is neither the shipped entry nor its repair, so this tool does not know what it'
      + ' would be writing over. Re-read the provenance before touching it.');
    fs.writeFileSync(OUT_TXT, L.join('\n') + '\n');
    process.exit(1);
  }
  if (inv.some(([, v]) => !v)) {
    say('REFUSED: an invariant failed, so the schema text was not written.');
    fs.writeFileSync(OUT_TXT, L.join('\n') + '\n');
    process.exit(1);
  }
  if (state.indexOf('post-repair') === 0) {
    say('mode=apply  NOTHING TO DO: ' + SQL_REL + ' is already, byte-for-byte, the shipped entry with the 14');
    say('atoms removed. The repair is applied. Report mode and the acceptance runner stay green on this state;');
    say('re-running --apply is what this line exists to say is unnecessary.');
    fs.writeFileSync(OUT_TXT, L.join('\n') + '\n');
    process.exit(0);
  }
  fs.writeFileSync(SQL, P.buf);
  say('mode=apply  WROTE ' + SQL_REL);
  say('sha256_before=' + shaBuf(beforeBuf));
  say('sha256_after =' + shaBuf(P.buf));
  say('written_file_verified=' + (fs.readFileSync(SQL).equals(P.buf) ? 'byte-identical to the target' : 'MISMATCH'));
  say('lines_written=' + P.steps.length + '  file_line_count=' + P.out.length);
}

if (EMIT) {
  const header = [
    '-- Task 14.8-E - the reviewable replacement for usp_myRoomSetCostumeCharacterSetting.',
    '-- NOT RUN BY THIS TASK. The database is read-only here: no connection was opened and no statement was',
    '--   executed by any tool in this repository. Applying this file is an Owner action against a database that',
    '--   already exists, and until it is applied the running server keeps the behaviour the retained logs show.',
    '--',
    '-- Why: tools/task14_8e_sp_persistence_model.js replays both save procedures against the rows the Owner\'s',
    '--   booted server read back, out of the schema text as it stood BEFORE this repair and as it stands AFTER it.',
    '--   Its 8E-SPMODEL lines carry the counts. What separates the two procedures is one atom, `AND <bare> <> 0`,',
    '--   in 14 costume part rules and 0 avatar part rules - the table above (## how far the atom reaches) is that',
    '--   count measured out of this file, not asserted here. The read path is IFNULL(<column>,0)',
    '--   (AgentServer/AgentServer.Packet/ItemHandle.cs:281-298) and usp_checkMyCostumeSetting already writes 0 into',
    '--   these same columns to clear them, so a 0 in a costume column already means "nothing worn" in the schema;',
    '--   a save procedure that refuses to store 0 cannot record the unequip the client asked for.',
    '--',
    '-- What this file is: the procedure text exactly as it stands in ' + SQL_REL + ' right now, which is',
    '--   the shipped starter schema with that one atom removed from those 14 rules and nothing else changed.',
    '--   No table, column, index, parameter or statement was added, removed or reordered.',
    '--',
    '-- Safe investigation plan, in order, none of it run by this task:',
    '--   1. read-only, before:  SHOW CREATE PROCEDURE tr_game_db.usp_myRoomSetCostumeCharacterSetting;',
    '--      confirm the 14 `<> 0` atoms are still there and keep that output as the baseline.',
    '--   2. read-only, before:  for the Owner test account, SELECT fdTopBody and the other 13 part columns from',
    '--      UserCostumeCharacterSetting for the character being tested, and record which slot holds an item the',
    '--      player already tried to take off. That row is the stuck item.',
    '--   3. apply on a scratch copy of the database first, never on the only instance.',
    '--   4. re-run SHOW CREATE PROCEDURE and diff it against step 1: the only lines that may differ are the 14.',
    '--   5. boot AgentServer from the rebuilt binaries and have the Client unequip one costume item, then reload.',
    '--      Expected: the slot reads empty after the reload. That is the Level 6 observation only the Owner can make.',
    '--   6. read-only, after:  SELECT the same columns and confirm the cleared slot now holds 0.',
    '--',
  ].join('\n');
  // procBlock ends at the next CREATE DEFINER, which in a mysqldump is the scaffolding that opens the FOLLOWING
  // procedure. A standalone script must stop at this procedure's own END, so the dump tail is trimmed here and
  // its length is reported rather than dropped silently.
  const rawBody = repCos.body.replace(/^PROCEDURE/, 'CREATE PROCEDURE');
  const endMark = rawBody.lastIndexOf('\nEND ;;');
  if (endMark < 0) throw new Error('the costume procedure does not end with the dump "END ;;" marker - refusing to emit a half statement');
  const body = rawBody.slice(0, endMark + '\nEND ;;'.length);
  const trimmed = rawBody.length - body.length;
  const fixed = [
    'DROP PROCEDURE IF EXISTS `usp_myRoomSetCostumeCharacterSetting`;',
    'DELIMITER ;;',
    body,
    'DELIMITER ;',
    '',
    '# sha256 of the statement above: ' + sha(body),
    '# sha256 of the procedure text as it stands in ' + SQL_REL + ': ' + sha(repCos.body)
      + ' (this script is that text trimmed at its own END ;;, ' + trimmed
      + ' bytes of mysqldump scaffolding for the next procedure left out)',
  ].join('\n');
  if (!body.startsWith('CREATE PROCEDURE `' + PROC + '`(')) throw new Error('the emitted statement is not a CREATE PROCEDURE for ' + PROC);
  if (!body.endsWith('\nEND ;;')) throw new Error('the emitted statement does not end at END ;;');
  fs.writeFileSync(OUT_SQL, header + '\n\n' + fixed, 'utf8');
  say('wrote ' + path.relative(repo, OUT_SQL).replace(/\\/g, '/') + ' (unapplied proposal; ' + fixed.split('\n').length + ' lines)');
}

fs.writeFileSync(OUT_TXT, L.join('\n') + '\n');
