'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const exePath = process.argv[2];
if (!exePath) {
  console.error('Usage: node r188607_commandtarget_button_dispatch_acceptance.js <R188607-client.exe>');
  process.exit(2);
}
const exe = fs.readFileSync(exePath);
const expectedHash = '9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4';
const IMAGE_BASE = 0x140000000;
let checks = 0;
function ok(value, label) { if (!value) throw new Error('FAIL: ' + label); checks++; }
function sha(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
ok(sha(exe) === expectedHash, 'exact analyzed Client executable SHA-256');
const pe = exe.readUInt32LE(0x3c);
ok(exe.readUInt32LE(pe) === 0x00004550, 'PE signature');
const count = exe.readUInt16LE(pe + 6);
const optSize = exe.readUInt16LE(pe + 20);
const sec0 = pe + 24 + optSize;
const sections = [];
for (let i = 0; i < count; i++) {
  const p = sec0 + i * 40;
  sections.push({ va: exe.readUInt32LE(p + 12), vsize: exe.readUInt32LE(p + 8), raw: exe.readUInt32LE(p + 20), rsize: exe.readUInt32LE(p + 16) });
}
function off(va) {
  const rva = va - IMAGE_BASE;
  const s = sections.find(x => rva >= x.va && rva < x.va + Math.max(x.vsize, x.rsize));
  if (!s) throw new Error('VA outside mapped PE sections: 0x' + va.toString(16));
  return s.raw + (rva - s.va);
}
function bytes(va, n) { const p = off(va); return exe.subarray(p, p + n); }
function str(va) { const p = off(va); let q = p; while (q < exe.length && exe[q] !== 0) q++; return exe.subarray(p, q).toString('latin1'); }
function callTarget(va) { const p = off(va); ok(exe[p] === 0xe8, 'direct CALL opcode at 0x' + va.toString(16)); return va + 5 + exe.readInt32LE(p + 1); }
function call(va, target, label) { ok(callTarget(va) === target, label || ('CALL 0x' + va.toString(16) + ' -> 0x' + target.toString(16))); }
function sig(va, hex, label) { ok(bytes(va, Buffer.from(hex.replace(/\s+/g, ''), 'hex').length).equals(Buffer.from(hex.replace(/\s+/g, ''), 'hex')), label); }

// CCommandTarget obtains a generation-tagged ID and registers its target pointer.
call(0x1419d1c6e, 0x14022eb10, 'CCommandTarget ctor obtains CCommandManager');
call(0x1419d1c90, 0x140132fa0, 'CCommandTarget ctor pops an available slot');
call(0x1419d1ce2, 0x1419d2370, 'CCommandTarget ctor registers its ID/target pair');
sig(0x1419d1cbb, '41 89 48 04 c1 e1 0f 41 0b c9 41 89 08', 'generation increment and encoded ID construction');
sig(0x1419d1cd0, '89 4b 08', 'stores CCommandID in CCommandTarget+8');
sig(0x1419d1ce2, 'e8 89 06 00 00', 'register helper callsite');
sig(0x1419d2397, '81 e7 ff 7f 00 00', 'target registration indexes the target table by the low 15 ID bits');
sig(0x1419d2526, '4c 89 24 c8', 'target registration stores the object pointer in Manager+0x40 indexed by the ID slot');

// The Manager initializes a 0xFA0-slot generation table with generation 1.
sig(0x1419d2565, '48 c7 05 20 df 10 01 a0 0f 00 00', 'CCommandManager 0xFA0 slot capacity');
sig(0x1419d25fb, '42 c7 44 d8 04 01 00 00 00', 'initial slot generation is 1');
sig(0x1419d2613, '48 8b 05 a6 de 10 01 44 89 1c 88', 'initial free-slot heap population');

// CTRLobbyUI inherits the CommandTarget base through IntTRUserInterface.
call(0x14123b762, 0x141025540, 'CTRLobbyUI ctor enters IntTRUserInterface ctor');
call(0x14102555a, 0x1413e09b0, 'IntTRUserInterface ctor enters base UI ctor');
call(0x1413e09cc, 0x1419d1c50, 'base UI ctor enters CCommandTarget ctor');
sig(0x14123b753, '48 8d 2d 76 26 90 01', 'CTRLobbyUI singleton storage address materialization');

// A CGUIButton proxy reads its own command ID and dispatches through Manager -> target vtable+0x28.
call(0x1416eca58, 0x14022eb10, 'CGUIButton command proxy obtains CCommandManager');
sig(0x1416eca5d, '44 8b 8b 08 02 00 00', 'proxy reads full CCommandID from button+0x208');
sig(0x1416eca6f, '41 81 e0 ff 7f 00 00', 'proxy extracts the 15-bit slot index');
sig(0x1416eca80, '46 3b 0c c0', 'proxy validates full generation-tagged ID');
sig(0x1416eca8a, '4a 8b 0c c0', 'proxy resolves target pointer from Manager+0x40');
sig(0x1416eca93, '8b 07 4c 8d 44 24 30 89 44 24 30', 'proxy copies the incoming CCommandID into a stack argument');
sig(0x1416eca9e, '48 8d 54 24 48 8b 06 89 44 24 48', 'proxy copies the GUIControlID into a separate stack argument');
sig(0x1416ecaa9, '48 8b 01 ff 50 28', 'proxy invokes target virtual slot+0x28');
sig(0x1416ecab5, '8b 05 9d 6a 3a 01 89 83 08 02 00 00', 'invalid ID resets button command ID to sentinel');

// Factory context+0x08 dispatch value remains distinct from generated GUIControlID at +0x10.
sig(0x14002e95c, '8b 46 08 89 83 08 02 00 00', 'factory copies pre-existing context+0x08 dispatch value into CGUIButton+0x208');
call(0x14002e965, 0x141702710, 'factory obtains GUI Control Manager');
sig(0x14002e96a, '8b 4e 10 89 4c 24 40', 'factory reads generated GUIControlID previously written to context+0x10');
call(0x14002e988, 0x1416f31a0, 'factory registers GUIControlID in GUI Control Manager');

// CTRLobbyUI callback resolves the received GUIControlID back to the control name.
sig(0x141242798, '4d 8b e0 4c 8b fa 4c 8b f1', 'CTRLobbyUI callback preserves the two wrapper arguments (GUIControlID and CCommandID)');
call(0x1412427f6, 0x141702710, 'CTRLobbyUI::onButtonClick resolves GUIControlID through GUI Control Manager');
sig(0x14124280f, '48 8b 40 50', 'callback validates GUIControlID against manager ID array');
sig(0x141242819, '49 8b 40 78', 'callback finds the control-name node');
sig(0x141242848, '4c 8b 42 10', 'callback reads the resolved control-name string');
ok(str(0x141efa650) === 'EventChannelBtn', 'native EventChannelBtn dispatch-name literal');
sig(0x141242fc5, '48 8d 15 84 76 cb 00', 'CTRLobbyUI command handler compares the resolved control name to EventChannelBtn');
call(0x141242fcc, 0x141bd2fe8, 'EventChannelBtn name comparison uses the shared string comparator');
sig(0x141242fea, '41 83 be 40 0f 00 00 09', 'EventChannelBtn route exits when Lobby state+0xF40 equals 9');
call(0x141243039, 0x1410620d0, 'EventChannelBtn command route invokes the selector child builder');

// Script API registration: allocCommandID creates/looks up names; setCommandID resolves a control/name pair.
ok(str(0x141f899f8) === 'allocCommandID', 'allocCommandID script API name');
sig(0x1419d2094, 'c7 05 7a e4 10 01 a0 86 01 00', 'CCommandManager initializes the named-command ID counter to 100000');
sig(0x1418a9e25, '41 ff 85 88 00 00 00', 'allocCommandID advances the separate Manager+0x88 named-command counter');
sig(0x1418a9d57, '4d 8b 65 78', 'allocCommandID searches the Manager+0x78 name tree');
sig(0x1418a9e1a, '8b 5d 40', 'allocCommandID reuses the name-tree value stored at node+0x40');
sig(0x1418a9e9c, '8b c3', 'allocCommandID returns the allocated/reused name-tree value');
ok(str(0x141f8bbd0) === 'setCommandID(%d, ) : cannot find gui control.', 'setCommandID diagnostic string');
call(0x1418a9d0f, 0x14022eb10, 'allocCommandID obtains CCommandManager');
call(0x1418a9e44, 0x14191f940, 'allocCommandID inserts a newly allocated name/ID mapping');
call(0x1418b6756, 0x14022eb10, 'setCommandID obtains CCommandManager after GUI ID validation');
sig(0x1418b67be, '4c 8b 67 78', 'setCommandID searches the same Manager+0x78 name tree');
sig(0x1418b68df, '41 8b 46 40', 'setCommandID returns the mapped command ID stored in name node+0x40');

 // CCommandManager command-ID subscription bridge: command key -> generation-tagged CTarget ID list.
call(0x1419d1d86, 0x14022eb10, 'command subscription writer obtains CCommandManager');
sig(0x1419d1d9d, '48 8d 68 58', 'subscription writer roots its command dispatch tree at Manager+0x58');
call(0x1419d1dac, 0x1400f2a10, 'subscription writer searches the Manager+0x58 command-key tree');
sig(0x1419d1e20, '8b 5f 08', 'subscription writer reads target CTarget generation ID from target+8');
sig(0x1419d1edc, '89 58 1c', 'new command dispatch tree node stores the CCommandID key');
sig(0x1419d1f14, '89 1a', 'subscription writer appends a 32-bit target ID to the command recipient vector');
sig(0x1419d1f16, '48 83 46 08 04', 'subscription writer advances recipient vector by one DWORD');
call(0x1419d1f28, 0x1419d28f0, 'subscription writer grows command recipient vector when needed');

// CGUIButton fallback passes a non-direct CCommandID into the subscription dispatcher.
call(0x1416ecada, 0x1416d9780, 'CGUIButton proxy reaches fallback if direct target resolution fails');
sig(0x1416d97c7, '8b 0b', 'button fallback reads CCommandID from its wrapper');
sig(0x1416d97c9, '39 0d ad b3 20 01', 'button fallback checks the default command sentinel');
call(0x1416d97dd, 0x1419d20b0, 'button fallback dispatches the CCommandID via CCommandManager');

// The named command dispatcher looks up the CCommandID key then walks registered CTarget IDs.
sig(0x1419d2149, '4c 8b 43 58', 'command dispatcher reads Manager+0x58 command tree');
sig(0x1419d2160, '39 50 20', 'dispatcher compares incoming CCommandID against node+0x20');
sig(0x1419d2196, '48 8b 71 28', 'dispatcher obtains node recipient vector at +0x28');
sig(0x1419d21b8, '8b 1c b9', 'dispatcher reads recipient CTarget IDs from DWORD vector');
sig(0x1419d21c6, '81 e1 ff 7f 00 00', 'dispatcher extracts recipient CTarget slot index');
sig(0x1419d21da, '48 8b 48 18', 'dispatcher checks recipient generation against Manager+0x18');
sig(0x1419d21e3, '48 8b 40 40', 'dispatcher resolves recipient pointers from Manager+0x40');
sig(0x1419d21ff, 'ff 50 08', 'dispatcher invokes subscribed CTarget handler at virtual slot+0x08');


 
// GUI-load factory field provenance: generated GUIControlID output vs inherited dispatch value.
sig(0x14002e57c, '48 8b 01 ff 90 90 00 00 00', 'GUI control factory invokes its context virtual slot+0x90');
call(0x14002e87b, 0x1413e1ca0, 'GUI control factory calls the CTRUserInterface::loadGUI control-resolution helper');
ok(str(0x141f1b0a8) === 'CTRUserInterface::loadGUI failed! %s', 'resource helper carries the CTRUserInterface::loadGUI diagnostic');
sig(0x14002e927, '8b 43 50', 'factory reads generated GUIControlID from created control+0x50');
sig(0x14002e92a, '89 46 10', 'factory writes generated GUIControlID to context+0x10');
sig(0x14002e95c, '8b 46 08', 'factory reads pre-existing dispatch value from context+0x08');
sig(0x14002e95f, '89 83 08 02 00 00', 'factory copies context+0x08 to CGUIButton+0x208');
call(0x14002e965, 0x141702710, 'factory obtains GUI Control Manager after control creation');
sig(0x14002e96a, '8b 4e 10', 'factory re-reads generated GUIControlID from context+0x10');
call(0x14002e988, 0x1416f31a0, 'factory registers the generated GUIControlID in GUI Control Manager');
ok(exe.readBigUInt64LE(off(0x141efb528)) === 0x141246c30n, 'CTRLobbyUI dynamic vtable slot+0x90 resolves to Lobby hook');
ok(exe.readBigUInt64LE(off(0x141f1b210)) === 0x1413e1ab0n, 'CTRUserInterface base vtable slot+0x90 resolves to base UI hook');

console.log('PASS: ' + checks + ' R188607 CommandTarget/CGUIButton/factory dispatch checks');
console.log('INFO: context+0x10 is a generated GUIControlID; context+0x08 is copied to button+0x208. Exact EventChannelBtn owner-context binding remains unproven.');
