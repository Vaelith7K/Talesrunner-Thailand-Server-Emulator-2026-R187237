// Task 13 Increment 22 (built) / Increment 24 (owner-approved set) / Increment 25 (the set re-measured
// after the owner's live session) — scratch activation dry-run of the authorized Lobby candidate set.
//
// WHY THIS EXISTS. The owner has to decide one thing: which raw->logical pairs to approve so the
// R187237 client stops stalling after login. MASTER TASK section 7 says that decision packet must
// carry the exact candidate mappings, resolver validation and the risks. The pairs themselves are
// already rehearsed through the real resolvers (tools/tests/LoginLobbyActivationRehearsal.cs,
// Increment 21). What had never been tested is the OTHER half of the same decision: the pairs live
// inside a GENERATED file, and `node tools/gen_r187237_opcode_table.js` is the tool the project
// tells people to run. Before Increment 21 that command silently deleted an activation. Increment
// 21 made the lists carry over — but "it carries over" was asserted by a suite that seeded its own
// fixtures, never by seeding the actual Lobby candidate set and reading the result back.
//
// Increment 24 changed what this instrument is for. The owner authorized a set (four RX + two TX, which
// Increment 25 grew to five RX + three TX when the live session showed the Create Character request
// arriving untranslated), so
// the scenarios now split into three kinds: the inherited six-RX proposal (S1-S6), which stays in the
// record because the packet the owner read was written against it; the AUTHORIZED set (S9), which is
// the set being shipped and is now the baseline S0 regenerates; and the two states the authorization
// forbids (S10 widens it, S11 rolls it back) which show what the generator does when an operator
// edits beyond it. The generator has no knowledge of the authorization, so S10 is expected to CARRY —
// that is the finding, and tools/approved_activation_set.js is the guard it points at.
//
// WHAT THIS DOES. For each scenario it writes a scratch copy of the shipped table with the candidate
// pairs seeded into the two approval lists, runs the real generator against that scratch path, and
// records the exit code, every line the generator printed, and what the two lists contain afterwards.
// A scenario that the generator refuses is a scenario the owner cannot actually ship by editing the
// table, so both outcomes are evidence — the refusals are the useful ones.
//
// SAFETY. The shipped table is read, never written: the generator is only ever invoked with an
// explicit scratch path inside fs.mkdtempSync(os.tmpdir()), and refuseTarget() aborts the run before
// spawning anything if a target would resolve onto the shipped file. The scratch files are not valid
// inputs to a build and are deleted at the end. Nothing here approves a pair in the repository,
// opens Conf.EnableRxTranslation / EnableTxTranslation, grants an activation permission, starts a
// process that owns a socket, reads a database or touches a capture.
//
// Run: node tools/scratch_activation_dryrun.js [--json] [--out <path>]
//   --json  emit the machine-readable scenario record instead of markdown
//   --out   write the rendered document to a caller-chosen path (default: stdout only)
// The documented full regeneration (scenarios + compiled probe) is tools/run_increment25_scratch_dryrun.sh.
// Mutation-control hook: INC_DRYRUN_GENERATOR=<path> drives a scratch copy of the table generator, so
// tools/run_increment22_mutation_controls.sh and tools/run_increment24_mutation_controls.sh can prove
// the scenarios test its real guard rules.
'use strict';

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const approval = require("./approved_activation_set.js");

const ROOT = path.resolve(__dirname, "..");
const SHIPPED_TABLE = "AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs";
// Mutation-control hook, same shape as I21_GENERATOR: point this at a scratch copy of the generator to
// prove the scenarios below actually exercise its guard rules rather than remembering their outcome.
const GENERATOR = process.env.INC_DRYRUN_GENERATOR
  ? path.resolve(process.env.INC_DRYRUN_GENERATOR)
  : path.join(ROOT, "tools/gen_r187237_opcode_table.js");
const ARTIFACT = "reports/Task12/Task13/Task13_Increment25_ScratchActivationDryRun.md";
const EMPTY_INITIALIZER = "new List<KeyValuePair<ushort, ushort>>().AsReadOnly()";

// The pairs under review, read out of the shipped register's own rows. Each one is cited there;
// nothing in this file invents a mapping.
const CANDIDATE_RX = [
  { key: 858, value: 653, name: "eServer_GAME_OPTION_GET_REQ=>eServer_GetGameOption", manifest: false },
  { key: 1800, value: 1203, name: "eServer_GET_AVATAR_REQ", manifest: true },
  { key: 1761, value: 1129, name: "eServer_LIVE_MSG", manifest: true },
  { key: 217, value: 716, name: "eServer_GET_SERVER_TIME_REQ", manifest: true },
  { key: 1004, value: 429, name: "eServer_GAME_OPTION_SET_REQ", manifest: true },
  { key: 780, value: 1764, name: "eServer_LOG_OUT_REQ", manifest: true },
];
const CANDIDATE_TX = [
  { key: 815, value: 377, name: "eServer_GAME_OPTION_GET_ACK", manifest: true },
  { key: 1555, value: 71, name: "eServer_GET_AVATAR_ACK", manifest: true },
];
// MASTER TASK section 1 names this co-activation as a collision, and the Increment 21 rehearsal shows
// the real TX resolver throws on it. It is seeded here so the GENERATOR is tested against the same set.
const DIVINATION_TX = { key: 71, value: 914, name: "eServer_Divination_CHECK_FREE_ASK", manifest: true };
// The one addition the lobby-burst replay earns: raw 111 is the client's SHOP_REQUEST_CHECK_CASH_REQ,
// it IS in the manifest, and today it misdispatches into Handle_GetFamilyInfo.
const EXTRA_111_RX = { key: 111, value: 720, name: "eServer_SHOP_REQUEST_CHECK_CASH_REQ", manifest: true };
// The set the owner actually authorized on 2026-11-12 (authorization section 1): the six above minus
// 1004 -> 429 and 780 -> 1764. Read from tools/approved_activation_set.js, never re-typed here.
const AUTHORIZED_RX = approval.APPROVED_RX.map(p => ({ key: p.key, value: p.value, name: p.name, manifest: p.inManifest }));
const AUTHORIZED_TX = approval.APPROVED_TX.map(p => ({ key: p.key, value: p.value, name: p.name, manifest: p.inManifest }));
// The two states the authorization rules out: a widening by one unapproved RX pair (section 4), and a
// rollback to empty lists. Both are seeded so the record states what the GENERATOR does, which is not
// what the deployment may do.
const UNAPPROVED_1004_RX = { key: 1004, value: 429, name: "eServer_GAME_OPTION_SET_REQ (unapproved widening)", manifest: true };

const decl = (listName, pairs) => `public static readonly IReadOnlyList<KeyValuePair<ushort, ushort>> ${listName} = ${
  pairs.length === 0
    ? EMPTY_INITIALIZER
    : `new List<KeyValuePair<ushort, ushort>> { ${pairs.map(p => `new KeyValuePair<ushort, ushort>(${p.key}, ${p.value})`).join(", ")} }.AsReadOnly()`}`;

// The declaration is a single line in the shipped file; anchoring on the full declaration text means a
// seed that does not match exactly is a bug in this tool rather than a silently half-written table.
function replaceLine(source, listName, replacement) {
  const marker = `public static readonly IReadOnlyList<KeyValuePair<ushort, ushort>> ${listName} = `;
  const at = source.indexOf(marker);
  if (at < 0) throw new Error(`seed: no "${marker}" declaration in the source table`);
  const lineStart = source.lastIndexOf("\n", at) + 1;
  const lineEnd = source.indexOf(";", at);
  if (lineEnd < 0) throw new Error(`seed: the ${listName} declaration is never terminated`);
  const indent = source.slice(lineStart, at);
  return source.slice(0, lineStart) + indent + replacement + source.slice(lineEnd);
}

const SCENARIOS = [
  {
    id: "S0", title: "control: the shipped table regenerates byte-identically, seeded or not",
    rx: null, tx: null, baseline: true,
    mutate: null,
    expect: "carry", expectNotes: "baseline",
    why: "The candidate scenarios are only meaningful if seeding is the ONE thing that changes. This "
      + "runs the generator over an unmodified copy of the shipped file: whatever the two approval lists "
      + "hold right now — empty, or the authorized set — has to come back out byte for byte. Since "
      + "Increment 24 this is also the proof that a regeneration cannot widen the approved set, because "
      + "it cannot even re-encode it.",
  },
  {
    id: "S1", title: "the Lobby critical path: 6 RX + 2 TX as proposed",
    rx: CANDIDATE_RX, tx: CANDIDATE_TX,
    expect: "carry", expectNotes: 1,
    why: "This is the set MASTER TASK section 1 asks the owner to approve. It has to survive a "
      + "regeneration, otherwise the activation is unshippable by the documented toolchain. The owner "
      + "approved four of its six RX rows, not six; Increment 25 then added one RX row this packet never "
      + "proposed (1456 -> 345, the Create Character request the live session captured). S9 is the "
      + "authorized set; S1 is kept because the packet that was read and answered was written against "
      + "these six.",
  },
  {
    id: "S2", title: "the same set PLUS the Divination TX row 71->914",
    rx: CANDIDATE_RX, tx: CANDIDATE_TX.concat([DIVINATION_TX]),
    expect: "refuse", expectNotes: 1,
    why: "The chain collision MASTER TASK section 1 forbids. If the generator let this through, the "
      + "server would not boot after the edit; refusing it at generation time is the correct outcome.",
  },
  {
    id: "S3", title: "manifest-derivable only: the 5 RX + 2 TX that are rows of All",
    rx: CANDIDATE_RX.filter(p => p.manifest), tx: CANDIDATE_TX,
    expect: "carry", expectNotes: 0,
    why: "Isolates the single note S1 produces. If S3 is clean, the note belongs to 858->653 and to "
      + "nothing else, which is what the decision packet has to say about that pair.",
  },
  {
    id: "S4", title: "S1 plus the replay's evidence-based addition 111->720",
    rx: CANDIDATE_RX.concat([EXTRA_111_RX]), tx: CANDIDATE_TX,
    expect: "carry", expectNotes: 1,
    why: "Tests whether the recommended 7th RX pair can ride along with the critical six. It can: "
      + "111 is neither an existing key nor an existing value, so it chains with nothing.",
  },
  {
    id: "S5", title: "one raw approved twice with different targets (858->653 and 858->716)",
    rx: CANDIDATE_RX.concat([{ key: 858, value: 716, name: "duplicate-key control", manifest: true }]), tx: CANDIDATE_TX,
    // 0, not 1: this problem is found while reading the RX list, and the generator throws before it
    // flushes that list's notes, so 858 -> 653 is never mentioned. S2 is the 1-note refusal because its
    // problem is in TX, by which time the RX notes have already printed.
    expect: "refuse", expectNotes: 0,
    why: "The DG-01 shape: a proposal that repeats a key is vetoed rather than silently repaired. The "
      + "generator refuses so the operator learns before the server fails to start.",
  },
  {
    id: "S6", title: "a pair outside the ushort domain (70000 -> 5)",
    rx: CANDIDATE_RX.concat([{ key: 70000, value: 5, name: "out-of-domain control", manifest: false }]), tx: CANDIDATE_TX,
    expect: "refuse", expectNotes: 0,
    why: "A 16-bit opcode is the whole domain. The resolvers would never see 70000 (the wire read is "
      + "two bytes), so an edit that contains one is a mistake the tool should catch.",
  },
  {
    id: "S7", title: "the ApprovedRxEntries declaration deleted from the target",
    rx: [], tx: CANDIDATE_TX,
    mutate: src => {
      const marker = "public static readonly IReadOnlyList<KeyValuePair<ushort, ushort>> ApprovedRxEntries = ";
      const at = src.indexOf(marker);
      const lineStart = src.lastIndexOf("\n", at) + 1;
      const lineEnd = src.indexOf(";", at) + 1;
      return src.slice(0, lineStart) + src.slice(lineEnd);
    },
    expect: "refuse", expectNotes: 0,
    why: "The Increment 21 bug class: if the reader cannot locate a list it must NOT emit an empty one, "
      + "because that is exactly how an approved activation used to disappear.",
  },
  {
    id: "S8", title: "an initializer the tool cannot read as a list of pairs",
    rx: [], tx: [],
    // Written against the declaration, not against the empty list: since Increment 24 the shipped
    // initializer is not empty, and a hook that only matches the dormant text would "change nothing".
    mutate: src => src.replace(/ApprovedRxEntries = new List<KeyValuePair<ushort, ushort>>(\(\)| \{[^}]*\})\.AsReadOnly\(\)/,
      "ApprovedRxEntries = new KeyValuePair<ushort, ushort>[0]"),
    expect: "refuse", expectNotes: 0,
    why: "Fail-closed on shape. An approval list written some other way might approve something the "
      + "reader would parse differently than the compiler does.",
  },
  {
    id: "S9", title: "THE AUTHORIZED SET: 5 RX + 3 TX, the owner's two authorizations",
    rx: AUTHORIZED_RX, tx: AUTHORIZED_TX,
    expect: "carry", expectNotes: 1,
    why: "This is the set the tree ships. It has to carry through the documented generator with "
      + "one and only one NOTE — the one the owner accepted for 858 -> 653 — and it must carry with the "
      + "chain rule still intact, because 1555 -> 71 is only safe while 71 -> 914 stays out, and the new "
      + "1071 -> 1544 reply is only safe while 1544 is nobody's logical.",
  },
  {
    id: "S10", title: "the authorized set PLUS one pair section 4 excludes (1004 -> 429)",
    rx: AUTHORIZED_RX.concat([UNAPPROVED_1004_RX]), tx: AUTHORIZED_TX,
    expect: "carry", expectNotes: 1,
    why: "The finding this scenario exists to make: the generator is a carry-over tool, not an "
      + "authorization tool, so it CARRIES an unapproved widening without complaint. Nothing in the "
      + "toolchain stops an operator from over-activating; tools/approved_activation_set.js is the "
      + "guard that says so, and it is why the post-activation suites compare membership instead of "
      + "counting it.",
  },
  {
    id: "S11", title: "the documented rollback: both approval lists emptied again",
    rx: [], tx: [],
    expect: "carry", expectNotes: 0,
    why: "Section 8 of the decision packet promises that rollback is two list edits and two gate "
      + "edits. Rollback has to survive a regeneration too, or the empty state an operator writes "
      + "during an incident could come back as something else.",
  },
];

function parseLists(source) {
  const out = {};
  for (const listName of ["ApprovedRxEntries", "ApprovedTxEntries"]) {
    const marker = `public static readonly IReadOnlyList<KeyValuePair<ushort, ushort>> ${listName} = `;
    const at = source.indexOf(marker);
    out[listName] = at < 0 ? null : source.slice(at + marker.length, source.indexOf(";", at)).trim();
  }
  return out;
}

function manifestBlock(source) {
  const start = source.indexOf("public static readonly IReadOnlyList<Entry> All");
  const end = source.indexOf(".AsReadOnly();", start);
  return start < 0 || end < 0 ? null : source.slice(start, end);
}

function main() {
  const argv = process.argv.slice(2);
  const asJson = argv.includes("--json");
  const outAt = argv.indexOf("--out");
  const outPath = outAt >= 0 ? path.resolve(argv[outAt + 1]) : null;
  const emitAt = argv.indexOf("--emit-scratch");
  const emitScratch = emitAt >= 0 ? path.resolve(argv[emitAt + 1]) : null;

  const shippedSource = fs.readFileSync(path.join(ROOT, SHIPPED_TABLE), "utf8");
  const shippedManifest = manifestBlock(shippedSource);
  if (!shippedManifest) throw new Error("cannot locate the manifest block in the shipped table");
  const shippedLists = parseLists(shippedSource);
  // Before Increment 24 this preflight required both lists to be EMPTY, because every scenario was
  // written against a dormant baseline. That requirement is now wrong in both directions: it would
  // refuse to run on the tree the owner authorized, and it would accept a tree armed with pairs
  // nobody approved. So the preflight asks the one question that still matters — is this a state this
  // tool can describe? DORMANT and ARMED_APPROVED are; anything in between is a finding, and the
  // scenarios below have to be re-read by a human before another dry-run is worth its artifact.
  const baseline = approval.readStateIn(ROOT);
  const baselineVerdict = approval.classify(baseline);
  if (baselineVerdict.verdict === "ARMED_OTHER") {
    throw new Error(`preflight: the shipped tree is armed with a set the authorization does not describe — ${baselineVerdict.findings.join("; ")}`);
  }
  const armed = baselineVerdict.verdict === "ARMED_APPROVED";
  const baselineNotes = armed
    ? approval.APPROVED_RX.concat(approval.APPROVED_TX).filter(p => !p.inManifest).length
    : 0;
  const ownerMatch = (rxPairs, txPairs) => approval.sameSet(rxPairs, approval.APPROVED_RX)
    && approval.sameSet(txPairs, approval.APPROVED_TX);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "inc22-dryrun-"));
  const results = [];
  try {
    for (const sc of SCENARIOS) {
      const target = path.join(dir, `${sc.id}_table.cs`);
      let seeded = shippedSource;
      if (sc.mutate) {
        seeded = sc.mutate(seeded);
        if (seeded === shippedSource) throw new Error(`${sc.id}: the mutate hook changed nothing`);
      } else if (!sc.baseline) {
        seeded = replaceLine(replaceLine(shippedSource, "ApprovedRxEntries", decl("ApprovedRxEntries", sc.rx)),
          "ApprovedTxEntries", decl("ApprovedTxEntries", sc.tx));
      }
      // The generator is only ever pointed at a path inside the temp directory.
      if (path.resolve(target) === path.join(ROOT, SHIPPED_TABLE)) throw new Error("refusing to run the generator over the shipped table");
      const seededLists = parseLists(seeded);
      fs.writeFileSync(target, seeded);
      const run = spawnSync(process.execPath, [GENERATOR, target], { encoding: "utf8", cwd: ROOT });
      if (sc.id === "S9" && emitScratch && run.status === 0) {
        // The runner compiles the probe against the table the GENERATOR wrote from the AUTHORIZED
        // seed, not against a file this tool hand-seeded, so scratch-mode numbers describe a
        // carried-over activation of exactly the set being shipped.
        fs.mkdirSync(path.dirname(emitScratch), { recursive: true });
        fs.copyFileSync(target, emitScratch);
      }
      // Four machine-relative things would otherwise make this artifact un-diffable on another checkout,
      // which is how the mutation-control mirror caught them: the temp directory (its name changes every
      // run), the repository root (a refusal quotes the generator's own path and line), the Node version
      // printed in the epilogue of every uncaught throw, and the generator's own summary clause, which
      // quotes the target as path.relative(itsRoot, target) and so grows a "..\.." prefix the deeper the
      // checkout sits. That last one cannot be caught by string replacement — the prefix is whatever the
      // caller's depth makes it — so it is caught by shape: any path that ends in this run's target file
      // name is the target, however it was spelled.
      const rootWithSlashes = ROOT.split(path.sep).join("/");
      const targetBase = path.basename(target);
      const targetPathRe = new RegExp("[^\\s\"'()]*[\\\\/]" + targetBase.replace(/\./g, "\\."), "g");
      const scrub = line => line
        .replace(targetPathRe, `<scratch>${path.sep}${targetBase}`)
        .split(dir).join("<scratch>")
        .split(path.basename(dir)).join("<scratch>")
        .split(ROOT).join("<repo>")
        .split(rootWithSlashes).join("<repo>")
        .replace(/^Node\.js v\d+\.\d+\.\d+$/, "Node.js <version>");
      const rawLines = (((run.stdout || "") + (run.stderr || "")).replace(/\r\n/g, "\n").trim()).split("\n").filter(l => l.length);
      const stack = rawLines.filter(l => /^\s+at\s/.test(l)).length;
      const lines = rawLines.filter(l => !/^\s+at\s/.test(l)).map(scrub);
      const notes = lines.filter(l => l.startsWith("NOTE "));
      const verdict = run.status === 0 ? "carry" : "refuse";
      const afterSource = fs.readFileSync(target, "utf8");
      const after = parseLists(afterSource);
      const noteCount = notes.length;
      // The invariant a refusal has to satisfy is that NOTHING was written: the scratch file is still
      // byte-identical to what was seeded. Its note count is checked too, because a refusal can print
      // notes — the RX list is read first and its notes flush before the TX list throws, which is what
      // S2 does — so the number is information about the guard's read order, not a free pass.
      const untouched = afterSource === seeded;
      // "baseline" is resolved against the shipped tree, not remembered: the expected NOTE count is
      // however many of the authorized pairs are not rows of the manifest, which is the same question
      // the generator answers independently. If the two ever disagree, S0 goes red.
      const expectNotes = sc.expectNotes === "baseline" ? baselineNotes : sc.expectNotes;
      const seededRxPairs = sc.baseline ? baseline.rxPairs : sc.rx;
      const seededTxPairs = sc.baseline ? baseline.txPairs : sc.tx;
      // A scenario is only "as expected" when the whole shape matches: the verdict, the number of
      // notes the run prints, and the seeded lists surviving verbatim either way. Carrying — or
      // refusing — with a different warning count would mean this tool's model of the guard has gone
      // stale, which is exactly the defect Increment 24's S5 and S6 constants carried.
      const shapeOk = noteCount === expectNotes && untouched && (verdict === "carry"
        ? after.ApprovedRxEntries === seededLists.ApprovedRxEntries
          && after.ApprovedTxEntries === seededLists.ApprovedTxEntries
        : true);
      results.push({
        id: sc.id,
        title: sc.title,
        why: sc.why,
        baseline: !!sc.baseline,
        seeded_rx: seededRxPairs.map(p => `${p.key}->${p.value}`),
        seeded_tx: seededTxPairs.map(p => `${p.key}->${p.value}`),
        owner_approval_match: ownerMatch(seededRxPairs, seededTxPairs),
        mutated: !!sc.mutate,
        exit: run.status,
        verdict,
        expect: sc.expect,
        expect_notes: expectNotes,
        note_count: noteCount,
        matched: verdict === sc.expect && shapeOk,
        target_untouched: untouched,
        notes: notes.map(l => l.slice(5).trim()),
        carried_rx: after.ApprovedRxEntries,
        carried_tx: after.ApprovedTxEntries,
        survived: after.ApprovedRxEntries === seededLists.ApprovedRxEntries
          && after.ApprovedTxEntries === seededLists.ApprovedTxEntries,
        manifest_untouched: manifestBlock(afterSource) === shippedManifest,
        stack_lines_omitted: stack,
        stdout: lines,
      });
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  const shippedNow = fs.readFileSync(path.join(ROOT, SHIPPED_TABLE), "utf8");
  if (shippedNow !== shippedSource) throw new Error("the shipped table changed during the run — abort");

  const mismatched = results.filter(r => !r.matched);
  if (asJson) {
    process.stdout.write(JSON.stringify({ artifact: ARTIFACT, generator: GENERATOR, baseline: approval.classify(baseline), scenarios: results }, null, 1) + "\n");
  } else {
    process.stdout.write(render(results, baseline) + "\n");
  }
  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, render(results, baseline) + "\n");
    console.error(`scratch activation dry-run -> ${path.relative(ROOT, outPath)}`);
  }
  if (mismatched.length) {
    console.error(`DRY-RUN MISMATCH: ${mismatched.map(r => `${r.id} wanted ${r.expect}, generator gave ${r.verdict}`).join("; ")}`);
    process.exit(1);
  }
  const carried = results.filter(r => r.verdict === "carry").length;
  console.error(`  ${results.length} scenarios: ${carried} carried, ${results.length - carried} refused, every verdict as expected; shipped table byte-unchanged`);
}

function render(results, baseline) {
  const L = [];
  const push = s => L.push(s);
  push("# Task 13 Increment 25 — scratch activation dry-run of the owner-authorized Character-Flow + Lobby set");
  push("");
  push(`Generated by \`tools/scratch_activation_dryrun.js\` (do not hand-edit).`);
  push("Regenerate with `bash tools/run_increment25_scratch_dryrun.sh`, which also compiles and runs");
  push("the resolver probe whose output is appended below.");
  push("");
  push("## 1. What this measured, and what it is not");
  push("");
  push(`Every seeded scenario writes a scratch copy of \`${SHIPPED_TABLE}\` inside the OS temp directory`);
  push("with the pairs under review in the two approval lists, runs the real");
  push("`tools/gen_r187237_opcode_table.js` against that scratch path,");
  push("and reads back what the two approval lists contain afterwards. The shipped table is never a");
  push("target: the tool aborts before spawning if a path would resolve onto it, and re-reads it after");
  push("every run to prove the bytes did not move.");
  push("");
  push(`**Baseline this run started from: ${approval.classify(baseline).verdict} — ${approval.classify(baseline).summary}.**`);
  push("That line is the artifact's own claim about the tree it stood in, because the same");
  push(`${results.length} scenarios mean different things in a dormant tree and in an armed one: S0 is a`);
  push("no-op control while the lists are empty, and the carry-over proof of the live authorization once");
  push("they are not.");
  push("");
  push("This is **generation-time** evidence about the toolchain an operator has to use. It is not a");
  push("runtime test and not client behaviour. Nothing in this run writes to the shipped tree, opens a");
  push("gate, or grants a permission — the gates and the lists it describes are read, never set.");
  push("");
  push("## 2. The pairs under review");
  push("");
  push("| pair | direction | packet (from `LoginPathRegister`) | row of the 735-entry manifest | in the owner's authorized set |");
  push("|---|---|---|---|---|");
  const inAuthored = (dir, p) => (dir === "RX" ? approval.APPROVED_RX : approval.APPROVED_TX).some(a => a.key === p.key && a.value === p.value);
  for (const p of CANDIDATE_RX) push(`| ${p.key} -> ${p.value} | RX (raw -> logical) | \`${p.name}\` | ${p.manifest ? "yes" : "**no**"} | ${inAuthored("RX", p) ? "yes" : "no — section 4 excludes it"} |`);
  for (const p of CANDIDATE_TX) push(`| ${p.key} -> ${p.value} | TX (logical -> raw) | \`${p.name}\` | ${p.manifest ? "yes" : "**no**"} | ${inAuthored("TX", p) ? "yes" : "no — not in the authorized set"} |`);
  // Section 2 has to carry the WHOLE authorized set, so the pairs a later authorization added beyond the
  // lobby-burst proposal are rendered from the authorization itself rather than appended to the constant
  // lists above. A missing row is a FAIL in the acceptance suite; a hard-coded row would be a stale
  // sentence the day the set changes again.
  for (const [dir, label, list, candidates] of [
    ["RX", "RX (raw -> logical)", AUTHORIZED_RX, CANDIDATE_RX],
    ["TX", "TX (logical -> raw)", AUTHORIZED_TX, CANDIDATE_TX],
  ]) {
    for (const p of list.filter(p => !candidates.some(c => c.key === p.key && c.value === p.value))) {
      push(`| ${p.key} -> ${p.value} | ${label} | \`${p.name}\` | ${p.manifest ? "yes" : "**no**"} | yes |`);
    }
  }
  push(`| ${DIVINATION_TX.key} -> ${DIVINATION_TX.value} | TX | \`${DIVINATION_TX.name}\` | yes | no — **excluded from the proposal**, see S2 |`);
  push(`| ${EXTRA_111_RX.key} -> ${EXTRA_111_RX.value} | RX | \`${EXTRA_111_RX.name}\` | yes | no — section 4 names it unapproved |`);
  push("");
  // Where the added rows come from, because "it is authorized" is not the same claim as "a capture shows
  // it" — and the two are different for exactly these pairs.
  for (const [dir, list] of [["RX", approval.ADDITIONS_RX], ["TX", approval.ADDITIONS_TX]]) {
    for (const p of list) {
      push(`* **${p.key} -> ${p.value}** (${dir}, \`${p.name}\`) is not a pair the lobby-burst proposal `
        + `enumerated. It is in the authorized set because of: ${p.from}.`);
    }
  }
  push("## 3. Scenarios and outcomes");
  push("");
  push("| id | seeded RX | seeded TX | generator exit | verdict | expected | target bytes identical to seeded | manifest touched | `NOTE` lines | seeded set == the authorization |");
  push("|---|---|---|---|---|---|---|---|---|---|");
  for (const r of results) {
    push(`| ${r.id} | ${r.mutated ? "(mutated)" : (r.seeded_rx.length ? r.seeded_rx.join(", ") : "empty")}${r.baseline ? " *(shipped, unseeded)*" : ""} | ${r.mutated ? "(mutated)" : (r.seeded_tx.length ? r.seeded_tx.join(", ") : "empty")}${r.baseline ? " *(shipped, unseeded)*" : ""} | ${r.exit} | ${r.verdict} | ${r.expect} | ${r.target_untouched ? "yes" : "no"} | ${r.manifest_untouched ? "no" : "**yes**"} | ${r.note_count} | ${r.owner_approval_match ? "**yes**" : "no"} |`);
  }
  push("");
  push("`target bytes identical to seeded` is the strongest of these columns: a carrying run re-emits the");
  push("file and gets back exactly what was seeded (so the carry-over is verbatim, not a re-encoding),");
  push("and a refusing run never opens the file for writing at all.");
  push("");
  push("## 4. Per-scenario detail");
  push("");
  for (const r of results) {
    push(`### ${r.id} — ${r.title}`);
    push("");
    push(r.why);
    push("");
    push("```");
    for (const line of r.stdout) push(line);
    push("```");
    push("");
    if (r.verdict === "carry") {
      push(`Carried \`ApprovedRxEntries\`:\n\n\`\`\`csharp\n${r.carried_rx}\n\`\`\``);
      push("");
      push(`Carried \`ApprovedTxEntries\`:\n\n\`\`\`csharp\n${r.carried_tx}\n\`\`\``);
    } else {
      push("Because the generator threw before writing, the scratch file still holds exactly what was");
      push("seeded — a refusal cannot partially rewrite an approval list.");
    }
    push("");
  }
  const s0 = results.find(r => r.id === "S0");
  const s1 = results.find(r => r.id === "S1");
  const s3 = results.find(r => r.id === "S3");
  const s9 = results.find(r => r.id === "S9");
  const s10 = results.find(r => r.id === "S10");
  const s11 = results.find(r => r.id === "S11");
  push("## 5. What the outcomes change about the activation");
  push("");
  if (s9) {
    push(`- **S9 is the set being shipped, and it carries.** ${s9.notes.length === 1 ? `The generator prints exactly one NOTE: "${s9.notes[0]}"` : `Notes: ${JSON.stringify(s9.notes)}`} Its carried lists match the authorization${s9.survived ? " verbatim" : " — **but not verbatim, which is a defect**"}.`);
  }
  if (s1 && s3) {
    push(`- **The NOTE is narrow, not a general warning about the set.** S1 (the inherited six-RX proposal) and S9 (the authorized set) both print ${s1.note_count} and ${s9 ? s9.note_count : "?"} note line(s), and S3 — the proposal minus \`858 -> 653\` — prints ${s3.note_count}. One pair accounts for all of them, which is the condition the owner attached to accepting it: fail-closed, narrowly scoped to that mapping.`);
    push("- So the honest statement is: **`858 -> 653` is activatable and durable, but it is not derivable from the manifest and the toolchain will keep printing a warning about it.** It rests on the cross-name route evidence in `LoginPathRegister` (dispatch `ClientConnection.cs` case 653 -> `LobbyHandle.Handle_GetGameOption`), not on the name-join.");
    push("- **S2 refuses.** The Divination TX row cannot ride with `1555 -> 71`; the generator's chain rule mirrors the guard the real `OpcodeTxResolver` constructor already throws on, so the operator is told at edit time instead of at boot. Section 1 of the authorization keeps `71 -> 914` out for exactly this reason.");
    push("- **S4 carries and is still not shipped.** `111 -> 720` co-activates cleanly, but section 4 of the authorization names it unapproved, so it stays out of the lists and out of the digests.");
  }
  if (s0) {
    push(`- **S0 is the no-widening proof (${approval.classify(baseline).verdict} baseline).** An unmodified copy regenerates byte-identically${s0.target_untouched ? "" : " — **it did not**"}, so the carry-over reader cannot add, drop or re-encode an approved pair, and the evidence manifest no report cites stays as it is.`);
  }
  if (s10) {
    push(`- **S10 is the finding an operator needs to know: the generator CARRIES a widening.** Seeding the authorized set plus section 4's \`1004 -> 429\` exits ${s10.exit} with ${s10.note_count} note(s) and carries all ${s10.seeded_rx.length} RX pairs through. The toolchain is a carry-over tool, not an authorization tool. Membership is guarded by \`tools/approved_activation_set.js\`, which classifies this tree as \`ARMED_OTHER\`, and by the suites that compare the two lists to the authorized set instead of counting them.`);
  }
  if (s11) {
    push(`- **S11 proves the rollback shape carries too** (${s11.verdict}, ${s11.note_count} note(s)): emptying both lists is a legal, generator-stable state, which is what makes the documented rollback two list edits and two gate edits rather than a rebuild.`);
  }
  push("- **S7 and S8 stay fail-closed.** A missing declaration or an unreadable initializer stops the run before the file is written; the old silent-empty path is gone.");
  push("");
  push("## 6. Verification level");
  push("");
  push("Level 2 (unit/synthetic) and level 3 (acceptance) over a real tool and a real file: generator");
  push("exit codes, verbatim carry-over and refusal messages, measured on the shipped table's own bytes");
  push("in a scratch copy. The appended probe section raises the resolver half to level 1/2 (the shipped");
  push("`OpcodeRxResolver` / `OpcodeTxResolver` and `ActivationCandidateSet` compiled from source). It is");
  push("not level 5 (this run starts no process that owns a socket and opens no gate — it reads the gate");
  push("it finds), not level 6 (no R187237 behaviour observed) and not level 7 (no client ran). It proves");
  push("the set is shippable by the documented toolchain — not that R187237 enters the Lobby.");
  return L.join("\n");
}

main();
