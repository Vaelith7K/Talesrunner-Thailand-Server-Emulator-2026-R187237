// Early exits inside transaction spans expose possible unclosed transactions.
const fs = require('fs');
const path = require('path');

const SQL = path.join('database', 'tr_game_db_starter_20261012', 'tr_game_db_starter_20261012.sql');
const lines = fs.readFileSync(SQL, 'latin1').split(/\r?\n/);

const NAMES = process.argv.slice(2);
if (!NAMES.length) {
  process.stdout.write('usage: node tools/probe_shu_transaction_hygiene.js <proc> [<proc> ...]\n');
  process.exit(1);
}

function bodyOf(name) {
  const start = lines.findIndex(l => l.includes('PROCEDURE `' + name + '`('));
  if (start < 0) return null;
  let end = start;
  while (end < lines.length && !/^END ;;/.test(lines[end])) end++;
  return { start: start + 1, end: end + 1, text: lines.slice(start, end + 1) };
}

for (const name of NAMES) {
  const b = bodyOf(name);
  if (!b) { process.stdout.write(name + ': NOT IN THE DUMP\n'); continue; }
  const hits = [];
  b.text.forEach((l, i) => {
    const n = b.start + i;
    if (/START TRANSACTION/i.test(l)) hits.push([n, 'START TRANSACTION']);
    if (/^\s*COMMIT\s*;/i.test(l)) hits.push([n, 'COMMIT']);
    if (/^\s*ROLLBACK\s*;/i.test(l)) hits.push([n, 'ROLLBACK']);
    if (/\bHANDLER\b/i.test(l)) hits.push([n, 'HANDLER: ' + l.trim().slice(0, 60)]);
    const m = /\bLEAVE\s+(\w+)/i.exec(l);
    if (m) hits.push([n, 'LEAVE ' + m[1]]);
  });
  const starts = hits.filter(h => h[1] === 'START TRANSACTION').map(h => h[0]);
  const commits = hits.filter(h => h[1] === 'COMMIT').map(h => h[0]);
  const rollbacks = hits.filter(h => h[1] === 'ROLLBACK').length;
  const handlers = hits.filter(h => h[1].startsWith('HANDLER')).length;
  const inside = [];
  if (starts.length) {
    const s = starts[0];
    const c = commits.find(x => x > s);
    for (const h of hits) {
      if (h[1].startsWith('LEAVE') && h[0] > s && (c === undefined || h[0] < c)) inside.push(h);
    }
  }
  process.stdout.write(
    name + '  body ' + b.start + '-' + b.end
    + '  START=' + (starts.join(',') || '-')
    + '  COMMIT=' + (commits.join(',') || '-')
    + '  ROLLBACK=' + rollbacks + '  HANDLER=' + handlers
    + '  LEAVE-inside-txn=' + (inside.length ? inside.map(h => h[0] + '(' + h[1] + ')').join(' ') : 'none')
    + '\n');
}
