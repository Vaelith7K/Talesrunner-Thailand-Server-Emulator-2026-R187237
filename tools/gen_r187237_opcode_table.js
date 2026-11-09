// Regenerates AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs
// from csv/trgame_unpacked_opcode.csv (R187237 native wire) intersected with the
// R186632 logical enum in AgentServer.Structuring.Opcode/Opcodes.cs.
// Evidence-derived manifest only; runtime approval list stays empty until gated.
// Run: node tools/gen_r187237_opcode_table.js  (from project root)
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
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
out += "\t\t// Runtime-approved RX translations (raw -> logical). Empty until a mapping passes the\n";
out += "\t\t// body/route evidence gates (B-04/B-05). Identity pairs need no translation. Adding a pair\n";
out += "\t\t// here is an explicit activation decision; never populate from names alone.\n";
out += "\t\tpublic static readonly IReadOnlyList<KeyValuePair<ushort, ushort>> ApprovedRxEntries = new List<KeyValuePair<ushort, ushort>>().AsReadOnly();\n";
out += "\n\t\t// Runtime-approved TX translations (logical -> raw). Empty until a mapping passes the\n";
out += "\t\t// opcode + body evidence gates (B-05/B-06). Identity pairs need no translation. Adding a\n";
out += "\t\t// pair here is an explicit activation decision; never populate from names alone.\n";
out += "\t\tpublic static readonly IReadOnlyList<KeyValuePair<ushort, ushort>> ApprovedTxEntries = new List<KeyValuePair<ushort, ushort>>().AsReadOnly();\n";
out += "\t}\n}\n";
fs.writeFileSync(path.join(root, "AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs"), out);
console.log("Wrote R187237OpcodeTable.cs:", entries.length, "entries;", entries.filter(e => e.kind === "Identity").length, "identity,", entries.filter(e => e.kind === "Reshuffled").length, "reshuffled.");