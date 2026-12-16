// Generate the R188607 AgentServer raw-wire -> legacy-logical name manifest.
'use strict';
const fs=require('fs'),path=require('path'),root=path.resolve(__dirname,'..');
const lines=fs.readFileSync(path.join(root,'csv/trgame_unpacked_opcode.csv'),'utf8').replace(/^\uFEFF/,'').split(/\r?\n/);
if(lines[0]!=='Opcode,Name,Wire')throw new Error('Unexpected R188607 CSV header');
const byName=new Map(),wires=new Set();for(const line of lines.slice(1)){if(!line.trim())continue;const p=line.split(',');const raw=Number(p[0]),name=(p[1]||'').trim();if(!Number.isInteger(raw)||raw<0||raw>65535||!name||wires.has(raw)||byName.has(name))throw new Error('Invalid/duplicate CSV row '+line);wires.add(raw);byName.set(name,raw);}
const en={};for(const m of fs.readFileSync(path.join(root,'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs'),'utf8').matchAll(/^\s*([A-Za-z0-9_]+)\s*=\s*(\d+)\s*,?\s*$/gm))en[m[1]]=Number(m[2]);
const entries=Object.entries(en).filter(([n])=>n.startsWith('eServer_')&&byName.has(n)).map(([name,logical])=>({name,raw:byName.get(name),logical})).sort((a,b)=>a.raw-b.raw);
if(new Set(entries.map(x=>x.raw)).size!==entries.length||new Set(entries.map(x=>x.logical)).size!==entries.length)throw new Error('R188607 mapping collision');
let out='// GENERATED from R188607 CSV. Approval lists intentionally empty.\nusing System.Collections.Generic;\nnamespace AgentServer.Structuring.Opcode\n{\n public static class R188607OpcodeTable\n {\n  public const string ProfileId = "R188607";\n  public sealed class Entry { public readonly string Name; public readonly ushort RawWire; public readonly ushort Logical; public readonly bool Identity; public Entry(string n,ushort r,ushort l){Name=n;RawWire=r;Logical=l;Identity=r==l;} }\n  public static readonly IReadOnlyList<Entry> All = new List<Entry>\n  {\n';
for(const e of entries)out+='   new Entry("'+e.name+'", '+e.raw+', '+e.logical+'),\n';
out+='  }.AsReadOnly();\n  public static readonly IReadOnlyList<KeyValuePair<ushort,ushort>> ApprovedRxEntries = new List<KeyValuePair<ushort,ushort>>().AsReadOnly();\n  public static readonly IReadOnlyList<KeyValuePair<ushort,ushort>> ApprovedTxEntries = new List<KeyValuePair<ushort,ushort>>().AsReadOnly();\n }\n}\n';
fs.writeFileSync(path.join(root,'AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs'),out,'utf8');console.log('R188607 Agent entries',entries.length,'reshuffled',entries.filter(x=>x.raw!==x.logical).length);
