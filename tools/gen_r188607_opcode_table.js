// Generate the R188607 AgentServer raw-wire -> legacy-logical name manifest.
'use strict';
const fs=require('fs'),path=require('path'),root=path.resolve(__dirname,'..');
const lines=fs.readFileSync(path.join(root,'csv/trgame_unpacked_opcode.csv'),'utf8').replace(/^\uFEFF/,'').split(/\r?\n/);
if(lines[0]!=='Opcode,Name,Wire')throw new Error('Unexpected R188607 CSV header');
const byName=new Map(),wires=new Set();for(const line of lines.slice(1)){if(!line.trim())continue;const p=line.split(',');const raw=Number(p[0]),name=(p[1]||'').trim();if(!Number.isInteger(raw)||raw<0||raw>65535||!name||wires.has(raw)||byName.has(name))throw new Error('Invalid/duplicate CSV row '+line);wires.add(raw);byName.set(name,raw);}
const en={};for(const m of fs.readFileSync(path.join(root,'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs'),'utf8').matchAll(/^\s*([A-Za-z0-9_]+)\s*=\s*(\d+)\s*,?\s*$/gm))en[m[1]]=Number(m[2]);
const entries=Object.entries(en).filter(([n])=>n.startsWith('eServer_')&&byName.has(n)).map(([name,logical])=>({name,raw:byName.get(name),logical}));
// Preserve the existing, reviewed cross-name Game Option alias which is not a CSV symbol match.
entries.push({name:'eServer_GAME_OPTION_GET_REQ (alias eServer_GetGameOption)',raw:1652,logical:653});
entries.sort((a,b)=>a.raw-b.raw);
if(new Set(entries.map(x=>x.raw)).size!==entries.length||new Set(entries.map(x=>x.logical)).size!==entries.length)throw new Error('R188607 mapping collision');
// Only explicitly reviewed protocol aliases are activated by this manifest generator.
// Farm Craft is a shared logical symbol declared by both server layers: R188607 wire 2158,
// logical 2166. RX and TX remain gated by the runtime translation flags.
const APPROVED_PROTOCOL_SYMBOLS = new Set(['eServer_FARM_CRAFT_PROTOCOL']);
const approved = entries.filter(e => APPROVED_PROTOCOL_SYMBOLS.has(e.name));
if (approved.length !== APPROVED_PROTOCOL_SYMBOLS.size) throw new Error('Missing reviewed R188607 protocol symbol');
const rxInit = approved.length
  ? 'new List<KeyValuePair<ushort,ushort>>{'+approved.map(e=>'new KeyValuePair<ushort,ushort>('+e.raw+','+e.logical+')').join(',')+'}.AsReadOnly()'
  : 'new List<KeyValuePair<ushort,ushort>>().AsReadOnly()';
const txInit = approved.length
  ? 'new List<KeyValuePair<ushort,ushort>>{'+approved.map(e=>'new KeyValuePair<ushort,ushort>('+e.logical+','+e.raw+')').join(',')+'}.AsReadOnly()'
  : 'new List<KeyValuePair<ushort,ushort>>().AsReadOnly()';
let out = [
  '// GENERATED from R188607 CSV. Reviewed protocol aliases only in approval lists.',
  'using System.Collections.Generic;',
  'namespace AgentServer.Structuring.Opcode',
  '{',
  ' public static class R188607OpcodeTable',
  ' {',
  '  public const string ProfileId = "R188607";',
  '  public sealed class Entry { public readonly string Name; public readonly ushort RawWire; public readonly ushort Logical; public readonly bool Identity; public Entry(string n,ushort r,ushort l){Name=n;RawWire=r;Logical=l;Identity=r==l;} }',
  '  public static readonly IReadOnlyList<Entry> All = new List<Entry>',
  '  {',
].join('\n') + '\n';
for (const e of entries) out += '   new Entry("'+e.name+'", '+e.raw+', '+e.logical+'),\n';
out += '  }.AsReadOnly();\n';
out += '  // Evidence-backed Farm Craft alias; logical 2166 maps to native R188607 wire 2158.\n';
out += '  public static readonly IReadOnlyList<KeyValuePair<ushort,ushort>> ApprovedRxEntries = '+rxInit+';\n';
out += '  public static readonly IReadOnlyList<KeyValuePair<ushort,ushort>> ApprovedTxEntries = '+txInit+';\n';
out += ' }\n}\n';
fs.writeFileSync(path.join(root,'AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs'),out,'utf8');
console.log('R188607 Agent entries',entries.length,'reshuffled',entries.filter(x=>x.raw!==x.logical).length,'reviewed aliases',approved.length);
