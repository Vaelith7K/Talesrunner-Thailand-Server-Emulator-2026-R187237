// Export profile-specific Agent RX/TX and Room RX/TX files.
// Usage: node tools/gen_client_opcode_maps.js [ClientId]
'use strict';
const fs=require('fs'),path=require('path'),root=path.resolve(__dirname,'..');
const PROFILES=[
 {id:'R187237',agent:'AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs',room:'RoomServer/RoomServer.Structuring.Opcode/R187237RoomOpcodeTranslator.cs'},
 {id:'R188607',agent:'AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs',room:'RoomServer/RoomServer.Structuring.Opcode/R188607RoomOpcodeTranslator.cs'}
];
function read(p){return fs.readFileSync(path.join(root,p),'utf8');}
function parseAgent(p){
 const c=read(p.agent),entries=[...c.matchAll(/new Entry\("([^"]+)",\s*(\d+),\s*(\d+)\)/g)].map(m=>({name:m[1],source:+m[2],target:+m[3]}));
 function approved(k){const m=c.match(new RegExp(k+'Entries\\s*=\\s*new List<KeyValuePair<ushort,\\s*ushort>>\\s*\\{([\\s\\S]*?)\\}','m'));if(!m)throw Error('Missing '+k);return [...m[1].matchAll(/new KeyValuePair<ushort,\s*ushort>\((\d+),\s*(\d+)\)/g)].map(m=>({name:'approved_'+k.toLowerCase(),source:+m[1],target:+m[2]}));}
 const ar=approved('ApprovedRx'),at=approved('ApprovedTx'),rx=new Map(),tx=new Map();
 function add(map,x){const old=map.get(x.source);if(old&&old.target!==x.target)throw Error(p.id+' duplicate/conflicting '+x.source);if(!old)map.set(x.source,x);}
 for(const e of entries){if(e.source===e.target)continue;add(rx,e);add(tx,{name:e.name,source:e.target,target:e.source});}
 ar.forEach(x=>add(rx,x));at.forEach(x=>add(tx,x));
 return {rx:[...rx.values()],tx:[...tx.values()],ar,at};
}
function room(p,k){const c=read(p.room),blocks=[...c.matchAll(/private static readonly Dictionary<ushort,\s*ushort>\s+(WireToLegacy|LegacyToWire)\s*=\s*new Dictionary<ushort,\s*ushort>\s*\{([\s\S]*?)\};/g)],b=blocks.find(x=>x[1]===k);if(!b)throw Error('Missing '+k);return [...b[2].matchAll(/\{\s*(\d+),\s*(\d+)\s*\},\s*\/\/\s*(.*)/g)].map(m=>({name:m[3].trim(),source:+m[1],target:+m[2]}));}
function tsv(rows){const a=rows.slice().sort((x,y)=>x.source-y.source),keys=new Set();for(const x of a){if(keys.has(x.source))throw Error('duplicate source '+x.source);keys.add(x.source);}return 'source_opcode\ttarget_opcode\tname\n'+a.map(x=>x.source+'\t'+x.target+'\t'+x.name.replace(/[\t\r\n]/g,' ')).join('\n')+'\n';}
const arg=process.argv[2],selected=arg?PROFILES.filter(x=>x.id.toLowerCase()===arg.toLowerCase()):PROFILES;if(!selected.length)throw Error('Unknown profile '+arg+'; add its Agent and Room source paths to PROFILES.');
for(const p of selected){const a=parseAgent(p),dir=path.join(root,'protocol-maps',p.id);fs.mkdirSync(dir,{recursive:true});const files={'agent_rx_broad.tsv':a.rx,'agent_tx_broad.tsv':a.tx,'agent_rx_approved.tsv':a.ar,'agent_tx_approved.tsv':a.at,'room_rx.tsv':room(p,'WireToLegacy'),'room_tx.tsv':room(p,'LegacyToWire')};for(const [n,v] of Object.entries(files))fs.writeFileSync(path.join(dir,n),tsv(v));console.log(p.id,JSON.stringify({agentRx:a.rx.length,agentTx:a.tx.length,approvedRx:a.ar.length,approvedTx:a.at.length,roomRx:files['room_rx.tsv'].length,roomTx:files['room_tx.tsv'].length}));}
