// Regenerates AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs
// from csv/trgame_unpacked_opcode.csv (R187237 native wire) intersected with the
// R186632 logical enum in AgentServer.Structuring.Opcode/Opcodes.cs.
// Evidence-derived manifest; the two runtime approval lists are NOT evidence-derived.
//
// Run: node tools/gen_r187237_opcode_table.js [outPath]   (default: the shipped table)
//
// Approval-list carry-over (Task 13 Increment 21)
// ------------------------------------------------
// ApprovedRxEntries / ApprovedTxEntries are the only runtime home for the operator's activation
// decision (OpcodeRxResolver.FromManifest / OpcodeTxResolver.FromManifest read nothing else), and
// they live inside this generated file. Before Increment 21 the generator hard-emitted both lists
// empty and fs.writeFileSync truncated the target, so the very command this file's own header
// ("Regenerate with tools/gen_r187237_opcode_table.js") tells a reader to run discarded every
// approved pair silently and printed a success line. On the Login -> Lobby critical path that made
// the unblock undocumentable: an approved 858->653 / 1800->1203 / 815->377 set existed only until
// the next regenerate.
//
// Now: whatever initializer is present in the target is read back and re-emitted VERBATIM, so an
// activation survives the toolchain that is allowed to rewrite the file, and no formatting,
// ordering or comment inside the list is normalised by this tool. A target whose declaration cannot
// be located and fully parsed is refused with a non-zero exit before anything is written, rather
// than reset. The runtime resolvers stay the semantic authority; the structural rules below mirror
// only what their constructors already throw on, so a set that would stop the server at boot is
// reported at generation time instead.
//
// Nothing here activates a mapping. Both lists are empty in the shipped tree, Conf.EnableRxTranslation
// and Conf.EnableTxTranslation stay false, and with both lists empty the emitted file is
// byte-identical to the one checked in before Increment 21.
'use strict';

const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const SHIPPED_TABLE = "AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs";
const target = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, SHIPPED_TABLE);

const csv = fs.readFileSync(path.join(root, "csv/trgame_unpacked_opcode.csv"), "utf8").split(/\r?\n/).filter(Boolean);
const enumSrc = fs.readFileSync(path.join(root, "AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs"), "utf8");
const en = {};
for (const m of enumSrc.matchAll(/^\s*([A-Za-z0-9_]+)\s*=\s*(\d+)\s*,?\s*$/gm)) en[m[1]] = parseInt(m[2]);
const csvByName = {};
for (let i = 1; i < csv.length; i++) {
  const p = csv[i].split(",");
  if (p.length >= 2 && /^\d+$/.test(p[0])) csvByName[p[1]] = parseInt(p[0]);
}
const entries = [];
for (const name of Object.keys(en)) {
  if (name in csvByName) {
    const w = csvByName[name], l = en[name];
    entries.push({ name, w, l, kind: w === l ? "Identity" : "Reshuffled" });
  }
}
entries.sort((a, b) => a.w - b.w || a.name.localeCompare(b.name));

// --- approval carry-over -----------------------------------------------------------------------------
// A fail-closed problem in a carried list stops the run before the target is opened for writing.
class CarryOverError extends Error {}

const LIST_TYPE = "IReadOnlyList<KeyValuePair<ushort, ushort>>";
const EMPTY_INITIALIZER = "new List<KeyValuePair<ushort, ushort>>().AsReadOnly()";
const AS_READONLY = ".AsReadOnly()";
const DECLARATION = `public static readonly ${LIST_TYPE}`;
// Any other field declaration inside the slice means this one was never terminated.
const DECLARATION_SHAPE = /public\s+static\s+readonly\b/;
// new KeyValuePair<ushort, ushort>( key , value ) — the type mention itself is followed by ">",
// so requiring the "(" keeps `List<KeyValuePair<ushort, ushort>>` out of the count.
const LITERAL_SHAPE = /KeyValuePair<\s*ushort,\s*ushort\s*>\s*\(/g;
const LITERAL_PAIR = /KeyValuePair<\s*ushort,\s*ushort\s*>\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)/g;

function carryOverProblems(listName, pairs, direction) {
  const problems = [];
  const notes = [];
  const seen = new Map();
  // Both resolvers take key === value out of the translate map and put it in an identity set
  // before either guard runs, so an identity pair is neither an ambiguity nor a chain.
  const translated = pairs.filter(p => p.key !== p.value);
  for (const p of pairs) {
    if (p.key > 65535 || p.value > 65535) {
      problems.push(`${listName}: (${p.key}, ${p.value}) is outside ushort; a 16-bit opcode is the whole domain of this table`);
    }
  }
  for (const p of translated) {
    const previous = seen.get(p.key);
    if (previous !== undefined && previous !== p.value) {
      problems.push(`${listName}: raw/logical ${p.key} is approved twice with different targets (${previous} and ${p.value}); `
        + `the ${direction} resolver throws Ambiguous mapping on this set, so the server would not start`);
    }
    seen.set(p.key, p.value);
  }
  for (const p of translated) {
    if (seen.has(p.value)) {
      problems.push(`${listName}: ${p.key} -> ${p.value} chains, because ${p.value} is itself an approved key; `
        + `the ${direction} resolver's chain guard throws on this set, so the server would not start`);
    }
  }
  for (const p of pairs) {
    if (p.key === p.value) notes.push(`${listName}: (${p.key}, ${p.value}) is an identity pair the resolver records but never translates`);
    // The manifest is keyed (raw wire, logical). RX pairs are already in that orientation; TX pairs
    // are reversed. Reading it one way for both would tell the operator that every approved TX pair
    // is unmanifested, which is the opposite of the truth.
    const inManifest = direction === "RX"
      ? entries.some(e => e.w === p.key && e.l === p.value)
      : entries.some(e => e.w === p.value && e.l === p.key);
    if (!inManifest) notes.push(`${listName}: (${p.key}, ${p.value}) is not a row of the name-matched manifest `
      + `(a cross-name route such as GAME_OPTION_GET_REQ=>GetGameOption is expected to be absent from All)`);
  }
  return { problems, notes };
}

function readCarriedInitializer(source, listName, direction) {
  const marker = `${DECLARATION} ${listName} = `;
  const at = source.indexOf(marker);
  if (at < 0) {
    throw new CarryOverError(`${listName}: no "${marker}" declaration found in ${path.relative(root, target)}. `
      + "Refusing to regenerate over a file whose approval list cannot be located: emitting an empty list here would "
      + "silently discard whatever the operator approved.");
  }
  const valueAt = at + marker.length;
  // The declaration ends at the first ";" that closes its line, and the approval-list initializer
  // never contains one of its own (its literals are comma-separated). Searching for a bare ";" would
  // stop inside the neighbouring comment ("...activation decision; never populate..."), and searching
  // for ".AsReadOnly();" would run on into the NEXT declaration, so the line rule is what makes a
  // damaged file produce a precise message instead of a misleading one.
  let semiAt = -1;
  for (let cursor = valueAt; cursor < source.length;) {
    const nl = source.indexOf("\n", cursor);
    const lineText = nl < 0 ? source.slice(cursor) : source.slice(cursor, nl);
    const trimmed = lineText.replace(/\s+$/, "");
    if (trimmed.endsWith(";")) {
      semiAt = cursor + trimmed.length - 1;
      break;
    }
    if (nl < 0) break;
    cursor = nl + 1;
  }
  if (semiAt < 0) {
    throw new CarryOverError(`${listName}: the declaration at offset ${at} is never terminated in ${path.relative(root, target)}. `
      + "Refusing to regenerate rather than guess at a half-written approval list.");
  }
  const initializer = source.slice(valueAt, semiAt);
  // If the scan ran past this declaration's own terminator it walked into the NEXT one, and reading
  // across that boundary would report the wrong list's contents as this list's approval.
  if (DECLARATION_SHAPE.test(initializer)) {
    throw new CarryOverError(`${listName}: the declaration at offset ${at} has no terminator of its own; the first line-ending ";" `
      + "belongs to a later declaration. Refusing to regenerate rather than read across a declaration boundary.");
  }
  if (!/^new\s+List<\s*KeyValuePair<\s*ushort,\s*ushort\s*>\s*>\s*(?:\(\s*\)|\{[\s\S]*\})\s*\.AsReadOnly\(\)$/.test(initializer)) {
    throw new CarryOverError(`${listName}: the initializer is not a "new List<KeyValuePair<ushort, ushort>>{...}.AsReadOnly()" `
      + "expression, so this tool cannot tell what it approves. Refusing to regenerate over it.");
  }
  const body = initializer.slice(0, initializer.length - AS_READONLY.length);
  const declared = (body.match(LITERAL_SHAPE) || []).length;
  const pairs = [];
  for (const m of body.matchAll(LITERAL_PAIR)) pairs.push({ key: parseInt(m[1]), value: parseInt(m[2]) });
  if (pairs.length !== declared) {
    throw new CarryOverError(`${listName}: ${declared} KeyValuePair<ushort, ushort> literals were found but only ${pairs.length} `
      + "parsed to two decimal operands. Refusing to regenerate over a malformed approval list.");
  }
  const { problems, notes } = carryOverProblems(listName, pairs, direction);
  if (problems.length) throw new CarryOverError(problems.join("\n"));
  for (const note of notes) console.log("NOTE  " + note);
  return { initializer, count: pairs.length };
}

let rx = { initializer: EMPTY_INITIALIZER, count: 0 };
let tx = { initializer: EMPTY_INITIALIZER, count: 0 };
let carriedFrom = null;
if (fs.existsSync(target)) {
  const existing = fs.readFileSync(target, "utf8");
  carriedFrom = path.relative(root, target) || target;
  rx = readCarriedInitializer(existing, "ApprovedRxEntries", "RX");
  tx = readCarriedInitializer(existing, "ApprovedTxEntries", "TX");
} else {
  console.log("WARNING no existing table at " + target + " — the approval lists are being emitted EMPTY.");
  console.log("WARNING An activation lives in this file; writing a fresh copy does not carry one over.");
}

let out = "";
out += "// GENERATED from csv/trgame_unpacked_opcode.csv (R187237 native wire) intersected with\n";
out += "// AgentServer.Structuring.Opcode.Opcodes (R186632 logical). Evidence-derived; do not hand-edit.\n";
out += "// Name-keyed manifest for Task 12-A.1. RawWire = R187237 client wire; Logical = server enum value.\n";
out += "// Regenerate with tools/gen_r187237_opcode_table.js. Classification: Identity (raw==logical) or Reshuffled.\n";
out += "using System.Collections.Generic;\n\nnamespace AgentServer.Structuring.Opcode\n{\n";
out += "\tpublic static class R187237OpcodeTable\n\t{\n";
out += "\t\tpublic const string ProfileId = \"R187237\";\n\n";
out += "\t\tpublic sealed class Entry\n\t\t{\n";
out += "\t\t\tpublic readonly string Name;\n\t\t\tpublic readonly ushort RawWire;\n\t\t\tpublic readonly ushort Logical;\n\t\t\tpublic readonly bool Identity;\n";
out += "\t\t\tpublic Entry(string name, ushort rawWire, ushort logical)\n\t\t\t{\n\t\t\t\tName = name; RawWire = rawWire; Logical = logical; Identity = rawWire == logical;\n\t\t\t}\n\t\t}\n\n";
out += "\t\t// Full name-matched manifest (NAME_MATCHED evidence only; not a runtime approval).\n";
out += "\t\tpublic static readonly IReadOnlyList<Entry> All = new List<Entry>\n\t\t{\n";
for (const e of entries) out += `\t\t\tnew Entry("${e.name}", ${e.w}, ${e.l}),\n`;
out += "\t\t}.AsReadOnly();\n\n";
out += "\t\t// Runtime-approved RX translations (raw -> logical): the operator's activation decision,\n";
out += "\t\t// carried verbatim through regeneration by tools/gen_r187237_opcode_table.js. Identity\n";
out += "\t\t// pairs need no translation. A pair appears here only because the owner approved that\n";
out += "\t\t// exact pair, and it takes effect only while Conf.EnableRxTranslation is on; approval is\n";
out += "\t\t// recorded in reports/Task12/Task13/, never inferred from names.\n";
out += `\t\t${DECLARATION} ApprovedRxEntries = ${rx.initializer};\n`;
out += "\n\t\t// Runtime-approved TX translations (logical -> raw): the operator's activation decision,\n";
out += "\t\t// carried verbatim through regeneration by tools/gen_r187237_opcode_table.js. Identity\n";
out += "\t\t// pairs need no translation. A pair appears here only because the owner approved that\n";
out += "\t\t// exact pair, and it takes effect only while Conf.EnableTxTranslation is on; approval is\n";
out += "\t\t// recorded in reports/Task12/Task13/, never inferred from names.\n";
out += `\t\t${DECLARATION} ApprovedTxEntries = ${tx.initializer};\n`;
out += "\t}\n}\n";
fs.writeFileSync(target, out);
console.log("Wrote R187237OpcodeTable.cs:", entries.length, "entries;", entries.filter(e => e.kind === "Identity").length, "identity,", entries.filter(e => e.kind === "Reshuffled").length, "reshuffled;",
  "approval lists carried: rx=" + rx.count + " tx=" + tx.count + (carriedFrom ? " from " + carriedFrom : " (no existing file)"), "; target:", target);
