#!/usr/bin/env node
// Task 14.8-E — reconcile the running server's own logged avatar states with the rule it documents.
//
// The offline matrix proves what the shipped merge does. This answers the stronger question the directive asks
// for: what the Owner's booted binaries actually did, recorded by the server itself. ProtocolDebug logs both
// sides of one request:
//
//   SaveCharSetting RAW  user=… real=<15 part values> cos=<15 part values> mode=… pairs=A/C
//   SaveCharSetting OK   user=… realChar=… realTop=… cosChar=… cosTop=… mode=… remain=…
//
// RAW is the wire as parsed, before the merge; OK is currentAccount.advancedAvatarInfo after it. The logged
// realTop/cosTop is part slot 2 (AvatarInfo.cs:13-15, m_topBody at FieldOffset 4 = index 2 of the part array),
// so what an OK line must show is fully determined by that half's wire slot 2 plus whatever memory held when
// the merge ran:
//
//   wire slot 2 is a kind or 0  -> that value, independent of memory (MyRoomHandle.cs:227-249)
//   wire slot 2 is 65535        -> whatever memory held  ("65535 = keep previous", MyRoomHandle.cs:207-209)
//
// Memory is NOT only written by SaveCharSetting, and that is the difference between this instrument and the
// first draft of it. The shipped writers that are observable in the same log are modelled with their own
// documented rules rather than assumed away:
//
//   GET_AVATAR usp ok=… top=… cosTop=…   ItemHandle.cs:216-245 loads the DB row and assigns it through
//                                         Account.setAvatarInfoAndSendTCP -> CopyItemPartsUnlessUnset
//                                         (Account.cs:992-1004): 65535 is skipped, and a 0 in slot 1..4 —
//                                         which includes the tracked slot 2 — is skipped too, so whatever
//                                         memory held survives that reload. The loaded values are logged,
//                                         so this writer leaves an observable state.
//   SaveDefaultCharacter OK … sendAvatar=true   MyRoomHandle.cs:1009-1021 -> myRoomSetDefaultCharacter
//                                         (:2647-2690) reloads BOTH halves from usp_myRoomSetDefaultCharacter
//                                         and assigns them through the same copy rule. The values are NOT
//                                         logged, so this is a chain break: the next keep-marker request is
//                                         uncheckable from the log, which is reported as such instead of
//                                         being counted as a deviation.
//   myRoomSetDefaultCharacter send …     the same reload, reached through the catch path.
//
// Writers with no log line at all (RM_PlayerEnterRoom / RM_SendPlayerInfo / RM_CreateFarmRoom_PlayerInfo
// assign a fresh AdvancedAvatarInfo) stay invisible, so a deviation that survives all of this is still a
// measurement to be explained rather than a verdict.
//
// Text only: no database, no socket, no client, no server, nothing written outside the output file.
//   node tools/task14_8e_log_reconcile.js [outTxt]
'use strict';
const fs = require('fs');
const path = require('path');

const repo = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
// two self-checks, because a reconciliation that reports zero deviations must show it could report more:
//   --invert-keep-rule              the overlay keeps what the wire says and replaces what the wire asked to
//                                   keep, i.e. the documented rule read backwards
//   --unmodel-savedefault-reload    the first draft of this instrument: assume SaveCharSetting is the only
//                                   writer of the avatar memory
// Both are expected to produce deviations; if either reports zero, the check has no teeth.
const CONTROL = flag('--invert-keep-rule');
const UNMODEL_SDC = flag('--unmodel-savedefault-reload');
// The clear/restore census below is a measurement of what the rows did, and the second control deliberately
// un-counts the reloads that carry it, so it only runs in measurement mode.
const CENSUS = !CONTROL && !UNMODEL_SDC;
const givenOut = args.find((a) => !a.startsWith('--'));
const OUT = givenOut || path.join(repo, 'reports/Task14/evidence/Task14_8e_log_reconcile_measured'
  + (CONTROL ? '.control_inverted_rule' : UNMODEL_SDC ? '.control_unmodelled_reload' : '') + '.txt');
const LOG_DIR = path.join(repo, 'bin/Logs/Agent/Warning');

const RAW_RE = /SaveCharSetting RAW user=(\S+) real=([\d,]+) cos=([\d,]+) mode=(\w+) pairs=(\d+)\/(\d+)/;
const OK_RE = /SaveCharSetting OK user=(\S+) realChar=(-?\d+) realTop=(-?\d+) cosChar=(-?\d+) cosTop=(-?\d+) mode=(\w+) remain=(-?\d+)/;
const REFUSE_RE = /SaveCharSetting part-list layout not understood declared=(-?\d+) bytesLeft=(-?\d+) capacity=(-?\d+)/;
const GETAV_RE = /GET_AVATAR usp ok=true character=(-?\d+) top=(-?\d+) cosTop=(-?\d+) mode=(\w+) user=(\S+)/;
const SDC_RE = /SaveDefaultCharacter OK user=(\S+) char=(-?\d+) was=(-?\d+) sendAvatar=(\w+)/;
const SDCEF_RE = /myRoomSetDefaultCharacter send user=(\S+)/;

const KEEP = 65535;
const out = [];
const say = (s) => { out.push(s); console.log(s); };

// Bug A looks exactly like this in the log: a request whose wire clears a slot leaves 0 in memory, and a later
// request whose wire only keeps markers leaves the OLD item there again, with a reload in between. The reload is
// the stored row read back — the query at ItemHandle.cs:281-298, which is what the GET_AVATAR usp line reports —
// so the row must still hold what was just cleared. tools/task14_8e_sp_persistence_model.js measures why the
// costume row can do that and the avatar row cannot; here it is only counted, per half.
const emptyHalf = () => ({ clears: 0, byRow: 0, atRequest: 0 });
const emptyCensus = () => ({ real: emptyHalf(), cos: emptyHalf() });
const census = emptyCensus();
// split by the binary that produced it, because the 14.8-D guard is the only equip-path difference between them
const byBinary = { pre: emptyCensus(), post: emptyCensus() };
const restoreRows = [];
const ROW_CAP = 200;

const files = fs.readdirSync(LOG_DIR).filter((n) => /_Agent\.log$/.test(n)).sort();

let boots = 0;
let bootsGuarded = 0;
let bootsWithRequests = 0; // boots that actually ran a SaveCharSetting request
let requests = 0;
let unconditional = 0;   // wire slot 2 is not 65535: the result does not depend on memory
let unconditionalOk = 0;
let keepChecked = 0;     // wire slot 2 is 65535 and a modelled prior state exists
let keepOk = 0;
let keepUncheckable = 0; // wire slot 2 is 65535 and the chain was broken by an unlogged reload
let deviations = 0;
const byCause = {};
const samples = [];
const perBoot = [];
const writers = { getavatar: 0, savedefault: 0, savedefault_send_failed: 0 };

/** what MergeWireKeepMaxIntoAccount leaves in a slot (MyRoomHandle.cs:219-248). */
const overlay = (memory, wire) => ((wire === KEEP) !== CONTROL ? memory : wire);
/** what CopyItemPartsUnlessUnset leaves in slot 1..4 (Account.cs:992-1004). */
const reloadCopy = (memory, loaded) => (loaded === KEEP || loaded === 0 ? memory : loaded);

for (const f of files) {
  const text = fs.readFileSync(path.join(LOG_DIR, f), 'utf8').split('\n');
  let pending = null;
  let lastRefusal = null;
  let sawAny = false;
  let guardLines = 0;
  let bootGetAvatar = 0;
  let bootSaveDefault = 0;
  const memory = {}; // user -> { realTop, cosTop, why } as the modelled writers left it
  const lines = {};  // user -> log lines seen since that user's last state observation
  const halfState = {}; // user -> { real: seq|null, cos: seq|null } last clear, at the reload count then
  const reloadSeq = {}; // user -> modelled reload writers seen so far this boot
  let bRequests = 0, bAgree = 0, bDev = 0, bUncheck = 0;
  const bc = emptyCensus();
  const addCensus = (half, field) => { census[half][field]++; bc[half][field]++; };

  /**
   * A reload that reads a non-zero value into a half the client had just cleared is the stored row disagreeing
   * with the clear. The marker stays set: the request surface confirms it separately, and the two counts answer
   * different questions (what the row held, once per reload, vs what the server ended up standing with).
   */
  const readBack = (user, half, logged, line) => {
    if (!CENSUS) return;
    const st = halfState[user];
    if (!st || st[half] === null || (reloadSeq[user] || 0) <= st[half]) return;
    const v = Number(logged);
    if (v === 0 || v === KEEP) return;
    addCensus(half, 'byRow');
    st[half + 'ByRow'] = true;
    if (restoreRows.length < ROW_CAP) {
      restoreRows.push([f, 'reload', line.slice(0, 19), user, half, st[half], reloadSeq[user], v,
        'the stored row read back at ItemHandle.cs:281-298']);
    }
  };

  for (const line of text) {
    for (const u of Object.keys(lines)) {
      if (line.includes(u)) lines[u]++;
    }

    const ga = GETAV_RE.exec(line);
    if (ga) {
      sawAny = true;
      bootGetAvatar++;
      writers.getavatar++;
      const user = ga[5];
      const prev = memory[user];
      reloadSeq[user] = (reloadSeq[user] || 0) + 1;
      // A reload into a half the client cleared is the stored row disagreeing with the clear. GET_AVATAR logs the
      // values it read, so this one is directly observable rather than inferred.
      readBack(user, 'real', ga[2], line);
      readBack(user, 'cos', ga[3], line);
      // the copy rule applies per half: a 0 or a keep marker in the loaded row leaves memory alone
      const load = (before, logged) => (before === undefined ? Number(logged) : reloadCopy(before, Number(logged)));
      memory[user] = {
        realTop: load(prev && prev.realTop, ga[2]),
        cosTop: load(prev && prev.cosTop, ga[3]),
        why: 'GET_AVATAR ' + line.slice(0, 19),
      };
      lines[user] = 0;
      continue;
    }

    const sd = SDC_RE.exec(line);
    if (sd && sd[4] === 'true') {
      sawAny = true;
      bootSaveDefault++;
      writers.savedefault++;
      if (!UNMODEL_SDC) {
        memory[sd[1]] = undefined;
        reloadSeq[sd[1]] = (reloadSeq[sd[1]] || 0) + 1;
      }
      lines[sd[1]] = 0;
      continue;
    }
    const sdEf = SDCEF_RE.exec(line);
    if (sdEf) {
      sawAny = true;
      writers.savedefault_send_failed++;
      memory[sdEf[1]] = undefined;
      reloadSeq[sdEf[1]] = (reloadSeq[sdEf[1]] || 0) + 1;
      lines[sdEf[1]] = 0;
      continue;
    }

    const r = RAW_RE.exec(line);
    if (r) {
      sawAny = true;
      pending = {
        ts: line.slice(0, 19), user: r[1],
        real: r[2].split(',').map(Number), cos: r[3].split(',').map(Number),
        mode: r[4], pairs: r[5] + '/' + r[6],
      };
      continue;
    }

    const ref = REFUSE_RE.exec(line);
    if (ref) {
      sawAny = true;
      guardLines++;
      lastRefusal = { declared: Number(ref[1]), bytesLeft: Number(ref[2]), capacity: Number(ref[3]) };
      continue;
    }

    const o = OK_RE.exec(line);
    if (!o) continue;
    sawAny = true;
    if (!pending || o[1] !== pending.user) { pending = null; continue; }
    const user = pending.user;
    const prev = memory[user];
    const gap = lines[user] || 0;
    lines[user] = 0;
    const got = { realTop: Number(o[3]), cosTop: Number(o[5]) };
    requests++;
    bRequests++;

    const judge = (half, wireVal, expected, logged) => {
      if (expected === undefined) {
        keepUncheckable++;
        bUncheck++;
        return;
      }
      if (wireVal === KEEP) keepChecked++; else unconditional++;
      if (logged === expected) {
        if (wireVal === KEEP) keepOk++; else unconditionalOk++;
        bAgree++;
        return;
      }
      deviations++;
      bDev++;
      const cause = half + ' wire=' + wireVal
        + ' pairs=' + pending.pairs
        + (lastRefusal ? ' guard_refusal=yes' : ' guard_refusal=no')
        + ' prior_state=' + (prev ? prev.why.split(' ')[0] : 'none')
        + ' lines_since_prior=' + (gap > 6 ? '7+' : gap);
      byCause[cause] = (byCause[cause] || 0) + 1;
      if (samples.length < 30) {
        samples.push([f, pending.ts, user, half, wireVal, expected, logged, pending.pairs,
          prev ? prev.why : 'no prior observation', prev ? prev.realTop : '-', prev ? prev.cosTop : '-', gap]);
      }
    };

    // overlay() already carries the whole rule: a keep marker with no modelled prior state predicts undefined,
    // which judge() reports as uncheckable rather than as a deviation.
    judge('real', pending.real[2], overlay(prev && prev.realTop, pending.real[2]), got.realTop);
    judge('cos', pending.cos[2], overlay(prev && prev.cosTop, pending.cos[2]), got.cosTop);

    const track = (half, wireVal, logged) => {
      const st = halfState[user] || (halfState[user] = { real: null, cos: null, realByRow: false, cosByRow: false });
      if (wireVal === 0 && logged === 0) {
        if (st[half] === null) addCensus(half, 'clears');
        st[half] = reloadSeq[user] || 0;
        st[half + 'ByRow'] = false;
        return;
      }
      if (wireVal === KEEP) {
        if (st[half] === null || (reloadSeq[user] || 0) <= st[half]) return;
        if (logged !== 0) {
          addCensus(half, 'atRequest');
          if (restoreRows.length < ROW_CAP) {
            restoreRows.push([f, 'request', pending.ts, user, half, st[half], reloadSeq[user], logged,
              st[half + 'ByRow'] ? 'the reload values are logged and hold this item'
                : 'reload reached usp_myRoomSetDefaultCharacter, whose values the server does not log']);
          }
        }
        st[half] = null;
        return;
      }
      // The client put something on deliberately (or cleared it and the merge disagreed): the clear is over.
      if (logged !== 0) st[half] = null;
    };
    if (CENSUS) {
      track('real', pending.real[2], got.realTop);
      track('cos', pending.cos[2], got.cosTop);
    }

    memory[user] = { realTop: got.realTop, cosTop: got.cosTop, why: 'OK ' + pending.ts };
    pending = null;
    lastRefusal = null;
  }

  if (sawAny) {
    boots++;
    if (bRequests > 0) bootsWithRequests++;
    if (guardLines > 0) bootsGuarded++;
    const bucket = guardLines > 0 ? byBinary.post : byBinary.pre;
    for (const h of ['real', 'cos']) {
      bucket[h].clears += bc[h].clears;
      bucket[h].byRow += bc[h].byRow;
      bucket[h].atRequest += bc[h].atRequest;
    }
    perBoot.push([f, bRequests, bAgree, bDev, bUncheck, guardLines, bootGetAvatar, bootSaveDefault,
      bc.real.clears + '/' + bc.real.atRequest, bc.cos.clears + '/' + bc.cos.atRequest,
      guardLines > 0 ? 'post-14.8-D' : 'older']);
  }
}

say('# Task 14.8-E — the running server reconciled with the rule it documents.');
say('# Generated by tools/task14_8e_log_reconcile.js from bin/Logs/Agent/Warning/*_Agent.log, read as text.');
say('# rule under test: MyRoomHandle.cs:207-209 "65535 = keep previous (matches SP + TRTHOLD)" and the overlay at');
say('#                  MyRoomHandle.cs:227-249 (any non-65535 wire value is written, 0 included).');
say('# modelled writers of the same memory: ItemHandle.cs:216-245 with Account.cs:992-1004 (GET_AVATAR reload,');
say('#                  values logged) and MyRoomHandle.cs:1009-1021 -> :2647-2690 (SaveDefaultCharacter reload,');
say('#                  values NOT logged -> the next keep marker is reported uncheckable, never as a deviation).');
say('# tracked field: part slot 2 = AvatarInfo.m_topBody (AvatarInfo.cs:13-15, FieldOffset 4).');
say('# mode: ' + (CONTROL ? 'CONTROL - the documented keep rule read backwards'
  : UNMODEL_SDC ? 'CONTROL - the SaveDefaultCharacter reload deliberately not modelled'
                : 'MEASUREMENT - the rule as documented and the reload writers as shipped'));
say('');
say('8E-LOGRECON boot_files=' + boots + ' boots_built_after_the_14_8_d_guard=' + bootsGuarded);
say('8E-LOGRECON requests_paired_raw_to_ok=' + requests);
say('8E-LOGRECON modelled_writers_seen getavatar_reload=' + writers.getavatar
  + ' savedefault_reload=' + writers.savedefault
  + ' savedefault_send_failed=' + writers.savedefault_send_failed);
say('8E-LOGRECON memory_independent wire_slot2_not_keep=' + unconditional + ' as_predicted=' + unconditionalOk
  + ' deviates=' + (unconditional - unconditionalOk));
say('8E-LOGRECON keep_markers with_modelled_prior_state=' + keepChecked + ' as_predicted=' + keepOk
  + ' deviates=' + (keepChecked - keepOk) + ' uncheckable_no_prior_state=' + keepUncheckable);
say('8E-LOGRECON checks=' + (unconditional + keepChecked) + ' agrees=' + (unconditionalOk + keepOk)
  + ' deviates=' + deviations);
say('8E-LOGRECON verdict=' + (deviations === 0
  ? 'every checkable request in every retained boot left exactly what the documented rule predicts, once the two'
    + ' observable reload writers are modelled; the rest are keep markers whose prior state the log does not record'
  : 'measured runtime deviation, see the rows below'));
say('');
say('8E-LOGRECON per_boot:');
say(['boot', 'requests', 'as_predicted', 'deviates', 'uncheckable', 'guard_refusals', 'getavatar_reloads',
  'savedefault_reloads', 'slot2_clears_then_restored_avatar', 'slot2_clears_then_restored_costume',
  'binary_proven_from_log'].join('\t'));
for (const b of perBoot) say(b.join('\t'));
const censusOut = () => {
  say('');
  say('8E-LOGRECON clear_restore — the log-fact version of Bug A, counted per half of the tracked slot.');
  say('# a clear is a request whose wire slot 2 is 0 and whose OK line logs 0, i.e. the server really did take the');
  say('#   item off in memory. A restore is a later request whose wire slot 2 only keeps and whose OK line logs a');
  say('#   non-zero value, with at least one reload of the stored row in between. The row is what brought it back.');
  say(['half', 'clears', 'reload_read_a_nonzero_row_back', 'cleared_item_standing_at_a_later_keep_request']
    .join('\t'));
  for (const h of ['real', 'cos']) {
    say([h === 'real' ? 'real(avatar)' : 'cos(costume)', census[h].clears, census[h].byRow, census[h].atRequest]
      .join('\t'));
  }
  say('');
  say('# the same census split by which binary produced it, since the 14.8-D guard is the only equip-path change');
  say('# between the two groups. "post" rows are boots whose log carries the guard refusal shape, which only a');
  say('# binary built after that commit can emit, so the group is identified from the log and not from a claim.');
  say(['binary_group', 'avatar_clears', 'avatar_restored_at_request', 'costume_clears',
    'costume_restored_at_request'].join('\t'));
  for (const k of ['pre', 'post']) {
    say([k === 'post' ? 'built_after_14_8_D_guard' : 'built_before_14_8_D_guard',
      byBinary[k].real.clears, byBinary[k].real.atRequest,
      byBinary[k].cos.clears, byBinary[k].cos.atRequest].join('\t'));
  }
  say('');
  say('# a clear is counted once; every reload that re-reads the same stale row is counted again, so byRow >= the');
  say('#   number of distinct reverts and atRequest is the request-surface count of them.');
  say('8E-LOGRECON clear_restore reading=' + (census.cos.atRequest > 0 && census.real.atRequest === 0
    ? 'the avatar half held all ' + census.real.clears + ' of its clears and the costume half lost '
      + census.cos.atRequest + ' of its ' + census.cos.clears + ' back to the stored row, in the boots built after'
      + ' the 14.8-D guard included. The two stores behave differently because the two procedures handle a 0'
      + ' differently; tools/task14_8e_sp_persistence_model.js measures that from the procedure text.'
    : 'no one-sided asymmetry in these counts; read the table'));
  if (!restoreRows.length) return;
  say('');
  say('8E-LOGRECON restore_rows:');
  say(['boot', 'surface', 'timestamp', 'user', 'half', 'reload_count_at_clear', 'reload_count_now',
    'value_logged', 'what_the_reload_read'].join('\t'));
  for (const r of restoreRows) say(r.join('\t'));
};
if (CENSUS) censusOut();
if (Object.keys(byCause).length) {
  say('');
  say('8E-LOGRECON deviation_shapes:');
  for (const k of Object.keys(byCause).sort((a, b) => byCause[b] - byCause[a]).slice(0, 12)) say('  ' + byCause[k] + 'x  ' + k);
}
if (samples.length) {
  say('');
  say('8E-LOGRECON deviation_rows:');
  say(['boot', 'timestamp', 'user', 'half', 'wire_slot2', 'expected', 'logged', 'pairs', 'prior_state',
    'prior_real_top', 'prior_cos_top', 'lines_since_prior'].join('\t'));
  for (const s of samples) say(s.join('\t'));
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out.join('\n') + '\n', 'utf8');
say('wrote ' + OUT);
