'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const exe = fs.readFileSync(process.argv[2]);
const expected = '9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4';
const IMAGE_BASE = 0x140000000;
let checks = 0;
function ok(v, label) { if (!v) throw new Error('FAIL: ' + label); checks++; }
function sha(b) { return crypto.createHash('sha256').update(b).digest('hex'); }
ok(sha(exe) === expected, 'exact R188607 executable SHA-256');
const pe = exe.readUInt32LE(0x3c), n = exe.readUInt16LE(pe + 6), opt = exe.readUInt16LE(pe + 20), sec0 = pe + 24 + opt;
const secs = [];
for (let i=0;i<n;i++) { const p=sec0+i*40; secs.push({va:exe.readUInt32LE(p+12),vs:exe.readUInt32LE(p+8),raw:exe.readUInt32LE(p+20),rs:exe.readUInt32LE(p+16)}); }
function off(va) { const r=va-IMAGE_BASE, s=secs.find(x=>r>=x.va && r<x.va+Math.max(x.vs,x.rs)); if(!s) throw Error('unmapped '+va.toString(16)); return s.raw+r-s.va; }
function bytes(va,n) { const p=off(va); return exe.subarray(p,p+n); }
function sig(va,h,label) { const b=Buffer.from(h.replace(/\\s+/g,''),'hex'); ok(bytes(va,b.length).equals(b),label); }
function call(va,target,label) { const p=off(va); ok(exe[p]===0xe8,label+' opcode'); ok(va+5+exe.readInt32LE(p+1)===target,label+' target'); }
// CTRLobbyUI constructor passes a local ControlID holder to the generic GUI resolver.
sig(0x14123c226,'8b 05 ac 69 85 01 89 45 a0','Main_Frame root load seeds the local ControlID holder');
sig(0x14123c22f,'4c 8d 85 40 01 00 00 48 8d 54 24 60 48 8d 4d a0','Main_Frame load passes local ControlID holder, path and output separately');
call(0x14123c23f,0x1413e1ca0,'CTRLobbyUI Main_Frame GUI resolver call');
sig(0x14123c244,'48 89 46 18','Main_Frame resolver result is stored at CTRLobbyUI+0x18');
sig(0x14123c4d6,'48 8b 46 18 8b 48 50 89 4d a0','Lobby GUI load derives its local holder from Main_Frame root control+0x50');
call(0x14123c4f0,0x1413e1ca0,'CTRLobbyUI Lobby GUI resolver call');
sig(0x14123c4f5,'48 8b d8 48 89 86 90 0f 00 00','Lobby GUI resolver result is stored at CTRLobbyUI+0xF90');
// Generic resolver forwards its first argument as a distinct ControlID context to the tree loader.
sig(0x1413e1cca,'49 8b f8 48 8b f2 48 8b d9','generic resolver preserves output, path and first context separately');
call(0x1413e1d27,0x1416ebc10,'generic resolver forwards the holder/path/output to GUI tree loader');
// The control factory has its own dynamic this; do not equate it with resolver RCX.
sig(0x14002e569,'48 8b f1','control factory preserves its own RCX as context this');
sig(0x14002e57c,'48 8b 01 ff 90 90 00 00 00','control factory invokes dynamic context vtable slot+0x90');
call(0x14002e87b,0x1413e1ca0,'control factory separately resolves nested GUI path');
sig(0x14002e927,'8b 43 50 89 46 10','created control+0x50 becomes factory context+0x10');
sig(0x14002e95c,'8b 46 08 89 83 08 02 00 00','pre-existing context+0x08 is copied to button+0x208');
ok(exe.readBigUInt64LE(off(0x141efb528))===0x141246c30n,'CTRLobbyUI vtable slot+0x90 target');
ok(exe.readBigUInt64LE(off(0x141f1b210))===0x1413e1ab0n,'CTRUserInterface base vtable slot+0x90 target');
console.log('PASS: '+checks+' GUI factory/context-owner boundary checks');
console.log('INFO: GUI resolver RCX is a local ControlID holder; factory this/context is a separate object. Its exact dynamic owner for Lobby ImageButton remains unproven.');
