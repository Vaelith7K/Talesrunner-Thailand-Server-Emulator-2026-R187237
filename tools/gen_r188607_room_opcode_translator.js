// Generate the R188607 Room inner eRoom_* RX/TX translator.
'use strict';
const fs=require('fs'),path=require('path'),root=path.resolve(__dirname,'..');
const lines=fs.readFileSync(path.join(root,'csv/trgame_unpacked_opcode.csv'),'utf8').replace(/^\uFEFF/,'').split(/\r?\n/);
if(lines[0]!=='Opcode,Name,Wire')throw new Error('Unexpected R188607 CSV header');
const byName=new Map();for(const line of lines.slice(1)){if(!line.trim())continue;const p=line.split(',');byName.set((p[1]||'').trim(),Number(p[0]));}
const en={};for(const m of fs.readFileSync(path.join(root,'RoomServer/RoomServer.Structuring.Opcode/RoomOpcodes.cs'),'utf8').matchAll(/^\s*([A-Za-z0-9_]+)\s*=\s*(\d+)\s*,?\s*$/gm))en[m[1]]=Number(m[2]);
const entries=Object.entries(en).filter(([n])=>n.startsWith('eRoom_')&&byName.has(n)).map(([name,logical])=>({name,raw:byName.get(name),logical}));
// Farm Craft is a shared server-protocol symbol carried inside the packed Room envelope.
const farmCraftWire = byName.get('eServer_FARM_CRAFT_PROTOCOL');
if (farmCraftWire !== 2158) throw new Error('Unexpected R188607 Farm Craft wire opcode: ' + farmCraftWire);
entries.push({name:'eServer_FARM_CRAFT_PROTOCOL',raw:farmCraftWire,logical:2166});
entries.sort((a,b)=>a.raw-b.raw);
if(new Set(entries.map(x=>x.raw)).size!==entries.length||new Set(entries.map(x=>x.logical)).size!==entries.length)throw new Error('R188607 Room mapping collision');
let out='// GENERATED from R188607 CSV.\nusing System.Collections.Generic;\nnamespace RoomServer.Structuring.Opcode\n{\n public static class R188607RoomOpcodeTranslator\n {\n  public const int MatchedEntryCount = '+entries.length+';\n  private static readonly Dictionary<ushort,ushort> WireToLegacy = new Dictionary<ushort,ushort> {\n';
for(const e of entries)out+='   { '+e.raw+', '+e.logical+' }, // '+e.name+'\n';
out+='  };\n  private static readonly Dictionary<ushort,ushort> LegacyToWire = new Dictionary<ushort,ushort> {\n';
for(const e of entries)out+='   { '+e.logical+', '+e.raw+' }, // '+e.name+'\n';
out+='  };\n  public static bool TryTranslateRx(ushort wireOpcode,out ushort legacyOpcode)=>WireToLegacy.TryGetValue(wireOpcode,out legacyOpcode);\n  public static bool TryTranslateTx(ushort legacyOpcode,out ushort wireOpcode)=>LegacyToWire.TryGetValue(legacyOpcode,out wireOpcode);\n }\n}\n';
fs.writeFileSync(path.join(root,'RoomServer/RoomServer.Structuring.Opcode/R188607RoomOpcodeTranslator.cs'),out,'utf8');console.log('R188607 Room mappings',entries.length);
