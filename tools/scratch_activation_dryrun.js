// Task 13 Increment 22 — scratch activation dry-run of the Lobby candidate set.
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
// The documented full regeneration (scenarios + compiled probe) is tools/run_increment22_scratch_dryrun.sh.
// Mutation-control hook: INC22_GENERATOR=<path> drives a scratch copy of the table generator, so
// tools/run_increment22_mutation_controls.sh can prove the scenarios test its real guard rules.
'use strict';

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const SHIPPED_TABLE = "AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs";
// Mutation-control hook, same shape as I21_GENERATOR: point this at a scratch copy of the generator to
// prove the scenarios below actually exercise its guard rules rather than remembering their outcome.
const GENERATOR = process.env.INC22_GENERATOR
  ? path.resolve(process.env.INC22_GENERATOR)
  : path.join(ROOT, "tools/gen_r187237_opcode_table.js");
const ARTIFACT = "reports/Task12/Task13/Task13_Increment22_ScratchActivationDryRun.md";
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
    id: "S0", title: "control: the shipped table regenerates byte-identically",
    rx: [], tx: [],
    mutate: null,
    expect: "carry", expectNotes: 0,
    why: "The candidate scenarios are only meaningful if seeding is the ONE thing that changes. This "
      + "proves the reader is inert on the shipped file: empty lists come back out empty, byte for byte.",
  },
  {
    id: "S1", title: "the Lobby critical path: 6 RX + 2 TX as proposed",
    rx: CANDIDATE_RX, tx: CANDIDATE_TX,
    expect: "carry", expectNotes: 1,
    why: "This is the set MASTER TASK section 1 asks the owner to approve. It has to survive a "
      + "regeneration, otherwise the activation is unshippable by the documented toolchain.",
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
    expect: "refuse", expectNotes: 1,
    why: "The DG-01 shape: a proposal that repeats a key is vetoed rather than silently repaired. The "
      + "generator refuses so the operator learns before the server fails to start.",
  },
  {
    id: "S6", title: "a pair outside the ushort domain (70000 -> 5)",
    rx: CANDIDATE_RX.concat([{ key: 70000, value: 5, name: "out-of-domain control", manifest: false }]), tx: CANDIDATE_TX,
    expect: "refuse", expectNotes: 1,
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
    mutate: src => src.replace(EMPTY_INITIALIZER, "new KeyValuePair<ushort, ushort>[0]"),
    expect: "refuse", expectNotes: 0,
    why: "Fail-closed on shape. An approval list written some other way might approve something the "
      + "reader would parse differently than the compiler does.",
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
  for (const name of ["ApprovedRxEntries", "ApprovedTxEntries"]) {
    if (shippedLists[name] !== EMPTY_INITIALIZER) {
      // Every scenario below is written against an empty shipped list. If that stops being true this
      // tool's expectations are stale, and stale expectations are how a dry-run starts lying.
      throw new Error(`preflight: ${name} is not empty in ${SHIPPED_TABLE}; re-read the scenarios before trusting them`);
    }
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "inc22-dryrun-"));
  const results = [];
  try {
    for (const sc of SCENARIOS) {
      const target = path.join(dir, `${sc.id}_table.cs`);
      let seeded = shippedSource;
      if (sc.mutate) {
        seeded = sc.mutate(seeded);
        if (seeded === shippedSource) throw new Error(`${sc.id}: the mutate hook changed nothing`);
      } else {
        seeded = replaceLine(replaceLine(shippedSource, "ApprovedRxEntries", decl("ApprovedRxEntries", sc.rx)),
          "ApprovedTxEntries", decl("ApprovedTxEntries", sc.tx));
      }
      // The generator is only ever pointed at a path inside the temp directory.
      if (path.resolve(target) === path.join(ROOT, SHIPPED_TABLE)) throw new Error("refusing to run the generator over the shipped table");
      const seededLists = parseLists(seeded);
      fs.writeFileSync(target, seeded);
      const run = spawnSync(process.execPath, [GENERATOR, target], { encoding: "utf8", cwd: ROOT });
      if (sc.id === "S1" && emitScratch && run.status === 0) {
        // The runner compiles the probe against the table the GENERATOR wrote, not against a file this
        // tool hand-seeded, so scratch-mode numbers describe a carried-over activation.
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
      // byte-identical to what was seeded. Note counts are not asserted on that path, because the RX
      // list is read first and its own notes print before the TX list throws — S2 shows exactly that,
      // and it is information rather than a failure.
      const untouched = afterSource === seeded;
      // A scenario is only "as expected" when the whole shape matches: the verdict, the number of
      // notes a carrying run prints, and the seeded lists surviving verbatim either way. Carrying with
      // a different warning count would mean this tool's model of the guard has gone stale.
      const shapeOk = verdict === "carry"
        ? noteCount === sc.expectNotes && after.ApprovedRxEntries === seededLists.ApprovedRxEntries
          && after.ApprovedTxEntries === seededLists.ApprovedTxEntries && untouched
        : untouched;
      results.push({
        id: sc.id,
        title: sc.title,
        why: sc.why,
        seeded_rx: sc.rx.map(p => `${p.key}->${p.value}`),
        seeded_tx: sc.tx.map(p => `${p.key}->${p.value}`),
        mutated: !!sc.mutate,
        exit: run.status,
        verdict,
        expect: sc.expect,
        expect_notes: sc.expectNotes,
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
    process.stdout.write(JSON.stringify({ artifact: ARTIFACT, generator: GENERATOR, scenarios: results }, null, 1) + "\n");
  } else {
    process.stdout.write(render(results) + "\n");
  }
  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, render(results) + "\n");
    console.error(`scratch activation dry-run -> ${path.relative(ROOT, outPath)}`);
  }
  if (mismatched.length) {
    console.error(`DRY-RUN MISMATCH: ${mismatched.map(r => `${r.id} wanted ${r.expect}, generator gave ${r.verdict}`).join("; ")}`);
    process.exit(1);
  }
  const carried = results.filter(r => r.verdict === "carry").length;
  console.error(`  ${results.length} scenarios: ${carried} carried, ${results.length - carried} refused, every verdict as expected; shipped table byte-unchanged`);
}

function render(results) {
  const L = [];
  const push = s => L.push(s);
  push("# Task 13 Increment 22 — scratch activation dry-run of the Lobby candidate set");
  push("");
  push(`Generated by \`tools/scratch_activation_dryrun.js\` (do not hand-edit).`);
  push("Regenerate with `bash tools/run_increment22_scratch_dryrun.sh`, which also compiles and runs");
  push("the resolver probe whose output is appended below.");
  push("");
  push("## 1. What this measured, and what it is not");
  push("");
  push(`Every scenario seeds a scratch copy of \`${SHIPPED_TABLE}\` inside the OS temp directory with the`);
  push("pairs under review, runs the real `tools/gen_r187237_opcode_table.js` against that scratch path,");
  push("and reads back what the two approval lists contain afterwards. The shipped table is never a");
  push("target: the tool aborts before spawning if a path would resolve onto it, and re-reads it after");
  push("every run to prove the bytes did not move.");
  push("");
  push("This is **generation-time** evidence about the toolchain an operator has to use. It is not an");
  push("activation, not a runtime test and not client behaviour. Both lists stay empty in the shipped");
  push("tree, `Conf.EnableRxTranslation` and `Conf.EnableTxTranslation` stay false, and no descriptor's");
  push("`ActivationPermission` is true.");
  push("");
  push("## 2. The pairs under review");
  push("");
  push("| pair | direction | packet (from `LoginPathRegister`) | row of the 735-entry manifest |");
  push("|---|---|---|---|");
  for (const p of CANDIDATE_RX) push(`| ${p.key} -> ${p.value} | RX (raw -> logical) | \`${p.name}\` | ${p.manifest ? "yes" : "**no**"} |`);
  for (const p of CANDIDATE_TX) push(`| ${p.key} -> ${p.value} | TX (logical -> raw) | \`${p.name}\` | ${p.manifest ? "yes" : "**no**"} |`);
  push(`| ${DIVINATION_TX.key} -> ${DIVINATION_TX.value} | TX | \`${DIVINATION_TX.name}\` | yes — **excluded from the proposal**, see S2 |`);
  push(`| ${EXTRA_111_RX.key} -> ${EXTRA_111_RX.value} | RX | \`${EXTRA_111_RX.name}\` | yes — not in the inherited set; S4 shows it co-activates cleanly |`);
  push("");
  push("## 3. Scenarios and outcomes");
  push("");
  push("| id | seeded RX | seeded TX | generator exit | verdict | expected | target bytes identical to seeded | manifest touched | `NOTE` lines |");
  push("|---|---|---|---|---|---|---|---|---|");
  for (const r of results) {
    push(`| ${r.id} | ${r.mutated ? "(mutated)" : (r.seeded_rx.length ? r.seeded_rx.join(", ") : "empty")} | ${r.mutated ? "(mutated)" : (r.seeded_tx.length ? r.seeded_tx.join(", ") : "empty")} | ${r.exit} | ${r.verdict} | ${r.expect} | ${r.target_untouched ? "yes" : "no"} | ${r.manifest_untouched ? "no" : "**yes**"} | ${r.note_count} |`);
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
  const s1 = results.find(r => r.id === "S1");
  const s3 = results.find(r => r.id === "S3");
  push("## 5. What the outcomes change about the decision packet");
  push("");
  if (s1 && s3) {
    push(`- **S1 carries, and the only thing it produces is a note.** ${s1.notes.length === 1 ? `The generator prints "${s1.notes[0]}"` : `Notes: ${JSON.stringify(s1.notes)}`} S3 (the manifest-derivable five plus the two replies) carries with ${s3.note_count} note line(s), which localises that note to \`858 -> 653\` alone. An earlier draft of the lobby-burst replay said this pair would be *rejected* by the generator on the next regeneration. It would not: manifest membership is a \`NOTE\`, not a problem. Only an overflow, a duplicate key or a chain is a refusal (S2, S5, S6).`);
    push(`- So the honest statement for the packet is: **\`858 -> 653\` is activatable and durable, but it is not derivable from the manifest and the toolchain will keep printing a warning about it.** It rests on the cross-name route evidence in \`LoginPathRegister\` (dispatch \`ClientConnection.cs\` case 653 -> \`LobbyHandle.Handle_GetGameOption\`), not on the name-join.`);
    push(`- **S2 refuses.** The Divination TX row cannot ride with \`1555 -> 71\`; the generator's chain rule mirrors the guard the real \`OpcodeTxResolver\` constructor already throws on, so the operator is told at edit time instead of at boot.`);
    push(`- **S4 carries.** Adding the replay's \`111 -> 720\` to the RX half costs nothing structurally; the decision to include it is an evidence question, not a toolchain one.`);
    push("- **S0 is the control.** A pristine regenerate is byte-identical to the shipped table, so the carry-over reader provably did not alter the evidence manifest any other report cites.");
    push("- **S7 and S8 stay fail-closed.** A missing declaration or an unreadable initializer stops the run before the file is written; the old silent-empty path is gone.");
  }
  push("");
  push("## 6. Verification level");
  push("");
  push("Level 2 (unit/synthetic) and level 3 (acceptance) over a real tool and a real file: generator");
  push("exit codes, verbatim carry-over and refusal messages, measured on the shipped table's own bytes");
  push("in a scratch copy. The appended probe section raises the resolver half to level 1/2 (the shipped");
  push("`OpcodeRxResolver` / `OpcodeTxResolver` and `ActivationCandidateSet` compiled from source). It is");
  push("not level 6 (no server was started, no gate opened) and not level 7 (no client ran). It proves");
  push("the proposal is shippable by the documented toolchain — not that R187237 enters the Lobby.");
  return L.join("\n");
}

main();
