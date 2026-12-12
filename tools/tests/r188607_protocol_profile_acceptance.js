// Static acceptance checks for the R188607 version-selected opcode profile.
'use strict';
const fs=require('fs');
function read(p){return fs.readFileSync(p,'utf8');}
function ok(v,m){if(!v)throw new Error(m);}
const csv=read('csv/trgame_unpacked_opcode.csv').trimEnd().split(/\r?\n/);
ok(csv[0]==='Opcode,Name,Wire','R188607 CSV header');
const rows=csv.slice(1).map(x=>x.split(','));
ok(rows.length===2457,'R188607 CSV row count: '+rows.length);
ok(new Set(rows.map(x=>x[0])).size===rows.length,'R188607 raw opcode uniqueness');
ok(new Set(rows.map(x=>x[1])).size===rows.length,'R188607 packet name uniqueness');
const table=read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const agent=[...table.matchAll(/new Entry\("([^"]+)",\s*(\d+),\s*(\d+)\)/g)];
ok(agent.length===726,'Agent mapping count: '+agent.length);
ok(agent.filter(x=>x[2]!==x[3]).length===708,'Agent reshuffled count');
ok(new Set(agent.map(x=>x[2])).size===agent.length,'Agent raw uniqueness');
ok(new Set(agent.map(x=>x[3])).size===agent.length,'Agent logical uniqueness');
const room=read('RoomServer/RoomServer.Structuring.Opcode/R188607RoomOpcodeTranslator.cs');
ok(/MatchedEntryCount\s*=\s*259/.test(room),'Room mapping count');
const roomPairs=[...room.matchAll(/\{\s*(\d+),\s*(\d+)\s*\}/g)];
ok(roomPairs.length===518,'Room RX/TX entry count: '+roomPairs.length);
ok(read('AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs').includes('FromBroadTestManifest(rxTranslationEnabled, profileId)'),'Agent profile selection');
ok(read('RoomServer/RoomServer.Structuring.Opcode/RoomOpcodeTranslator.cs').includes('R188607RoomOpcodeTranslator.TryTranslateTx'),'Room TX profile selection');
ok(read('AgentServer/AgentServer.Network/ProtocolDump.cs').includes('trgame_client_opcodes_R188607.tsv'),'Profile-specific ProtocolDump names');
ok(read('AgentServer/AgentServer/Conf.cs').includes('ClientProfileId = "R188607"'),'Agent default profile');
ok(read('RoomServer/RoomServer/Conf.cs').includes('ClientProfileId = "R188607"'),'Room default profile');
const myRoom=read('AgentServer/AgentServer.Packet/MyRoomHandle.cs');
ok(myRoom.includes('if (first == 2)')&&myRoom.includes('clientNodeCount * 6')&&myRoom.includes('reader.ReadLEUInt16()'),'MyRoom Status Confirm tail consumption');
ok(read('tools/gen_r187237_opcode_table.js').includes('csv/archive/R187237/trgame_unpacked_opcode.csv'),'R187237 generator remains pinned');
ok(read('tools/room_opcode_alignment_audit.js').includes('csv/archive/R187237/trgame_unpacked_opcode.csv'),'R187237 Room audit remains pinned');
ok(read('tools/room_opcode_alignment_audit_R188607.js').includes('R188607OpcodeTable.cs'),'R188607 Room audit manifest');
ok(read('tools/gen_wire_claim_census_R188607.js').includes("read('csv/trgame_unpacked_opcode.csv')"),'R188607 wire census source CSV');
console.log('R188607 profile static acceptance: PASS');
