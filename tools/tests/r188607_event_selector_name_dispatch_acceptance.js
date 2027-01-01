#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const crypto = require('node:crypto');

const EXPECTED_SHA256 = '9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4';
const IMAGE_BASE = 0x140000000n;
const file = process.argv[2];
if (!file) {
  console.error('Usage: node r188607_event_selector_name_dispatch_acceptance.js <R188607-client.exe>');
  process.exit(2);
}

const bytes = fs.readFileSync(file);
const sha = crypto.createHash('sha256').update(bytes).digest('hex');
const checks = [];
function ok(condition, label) {
  if (!condition) throw new Error(`FAIL: ${label}`);
  checks.push(label);
}
function u16(o) { return bytes.readUInt16LE(o); }
function u32(o) { return bytes.readUInt32LE(o); }
function u64(o) { return bytes.readBigUInt64LE(o); }
function cstr(o) {
  let end = o;
  while (end < bytes.length && bytes[end] !== 0) end++;
  return bytes.toString('ascii', o, end);
}

ok(sha === EXPECTED_SHA256, `Client SHA-256 ${EXPECTED_SHA256}`);
ok(bytes.toString('ascii', 0, 2) === 'MZ', 'DOS MZ signature');
const pe = u32(0x3c);
ok(bytes.toString('ascii', pe, pe + 4) === 'PE\0\0', 'PE signature');
const sectionCount = u16(pe + 6);
const optionalSize = u16(pe + 20);
const opt = pe + 24;
ok(u16(opt) === 0x20b, 'PE32+ optional header');
const imageBase = u64(opt + 24);
ok(imageBase === IMAGE_BASE, 'ImageBase 0x140000000');
const sectionTable = opt + optionalSize;
const sections = [];
for (let i = 0; i < sectionCount; i++) {
  const o = sectionTable + i * 40;
  sections.push({
    name: bytes.toString('ascii', o, o + 8).replace(/\0.*$/, ''),
    virtualSize: u32(o + 8),
    virtualAddress: u32(o + 12),
    rawSize: u32(o + 16),
    rawPointer: u32(o + 20),
  });
}
function off(va) {
  const rva = Number(BigInt(va) - imageBase);
  for (const s of sections) {
    const span = Math.max(s.virtualSize, s.rawSize);
    if (rva >= s.virtualAddress && rva < s.virtualAddress + span) {
      const result = s.rawPointer + (rva - s.virtualAddress);
      if (result >= 0 && result < bytes.length) return result;
    }
  }
  throw new Error(`VA not mapped by PE sections: 0x${BigInt(va).toString(16)}`);
}
function hexAt(va, hex) {
  const expected = Buffer.from(hex.replace(/\s+/g, ''), 'hex');
  return bytes.subarray(off(va), off(va) + expected.length).equals(expected);
}
function relTarget(va, opcode) {
  const o = off(va);
  ok(bytes[o] === opcode, `relative branch opcode at 0x${BigInt(va).toString(16)}`);
  return BigInt(va) + 5n + BigInt(bytes.readInt32LE(o + 1));
}
function qwordAt(va) { return u64(off(va)); }

// Root CTRLobbyUI::onButtonClick: Event_ prefix route to the child name-selection helper.
ok(cstr(off(0x141cdf044n)) === 'Event_', 'six-byte Event_ command prefix');
ok(relTarget(0x141243102n, 0xe8) === 0x141920f10n, 'prefix comparison helper call');
ok(hexAt(0x141243149n, '48 83 c0 fa'), 'incoming command length reduced by six-byte Event_ prefix');
ok(hexAt(0x141243169n, '48 83 c2 06'), 'suffix source pointer advanced by six-byte Event_ prefix');
ok(relTarget(0x14124322cn, 0xe8) === 0x1410629c0n, 'Event_ suffix dispatch to child name-map helper');

// Shared name-map selection helper: node fields, TypeID dispatcher and active-control state.
ok(hexAt(0x141062b19n, '8b 5f 40'), 'name-map node TypeID read at +0x40');
ok(hexAt(0x141062b1fn, '48 8b 77 48'), 'name-map node GUI-control pointer read at +0x48');
ok(relTarget(0x141062badn, 0xe8) === 0x141059540n, 'TypeID dispatcher call');
ok(relTarget(0x141062bbfn, 0xe8) === 0x1416d4610n, 'selected-control state setter call');
ok(hexAt(0x141062bc4n, '41 89 5c 24 30'), 'selected TypeID stored at context +0x30');
ok(hexAt(0x141062bc9n, '49 89 74 24 38'), 'selected GUI control stored at context +0x38');
ok(hexAt(0x141062a73n, '4d 8d 7c 24 40'), 'selection helper clears/reinitializes context string +0x40');

// The parent creates this class instance and loads the matching Lobby child GUI resource.
ok(cstr(off(0x141ed5480n)) === 'gui\\lobby\\LobbyChannelDlgEvent.gui', 'CTREventModeChannelUI resource path');
ok(hexAt(0x14122e845n, '48 8d 05 64 6c ca 00'), 'parent creates CTREventModeChannelUI vtable instance');
ok(hexAt(0x14122e84cn, '48 89 06'), 'parent stores CTREventModeChannelUI vtable');
ok(relTarget(0x14122e8c2n, 0xe8) === 0x141061bc0n, 'parent calls CTREventModeChannelUI Lobby GUI loader');

// RTTI-confirmed CTREventModeChannelUI virtual callback converges on the same helper.
ok(qwordAt(0x141ed54a8n) === 0x142666370n, 'CTREventModeChannelUI Complete Object Locator');
ok(qwordAt(0x141ed54b0n + 0x28n) === 0x141062f10n, 'CTREventModeChannelUI vtable slot +0x28');
const col = off(0x142666370n);
const typeDescriptorRva = u32(col + 12);
const typeDescriptorVa = IMAGE_BASE + BigInt(typeDescriptorRva);
ok(cstr(off(typeDescriptorVa + 16n)) === '.?AVCTREventModeChannelUI@@', 'CTREventModeChannelUI RTTI TypeDescriptor');
ok(relTarget(0x141062f3an, 0xe8) === 0x1416d6750n, 'virtual callback control resolver call');
ok(hexAt(0x141062f44n, '48 8d 50 60'), 'virtual callback reads resolved GUI object name at +0x60');
ok(relTarget(0x141062f55n, 0xe9) === 0x1410629c0n, 'virtual callback tail-calls shared selection helper');


 
// Root EventChannelBtn: CTRLobbyUI class identity, control lookup, handler branch and activation.
ok(qwordAt(0x141efb490n) === 0x142672540n, 'CTRLobbyUI primary-vtable Complete Object Locator');
const lobbyCol = off(0x142672540n);
const lobbyTypeRva = u32(lobbyCol + 12);
const lobbyTypeVa = IMAGE_BASE + BigInt(lobbyTypeRva);
ok(cstr(off(lobbyTypeVa + 16n)) === '.?AVCTRLobbyUI@@', 'CTRLobbyUI RTTI TypeDescriptor');
ok(qwordAt(0x141efb498n + 0x28n) === 0x141242760n, 'CTRLobbyUI onButtonClick vtable slot +0x28');
ok(qwordAt(0x141efb498n + 0x80n) === 0x14123c0a0n, 'CTRLobbyUI Lobby control lookup vtable slot +0x80');
ok(hexAt(0x14003147cn, 'ff 50 28'), 'generic GUI event broadcaster invokes listener vtable slot +0x28');
ok(cstr(off(0x141efa3c0n)) === 'SubLobbyFrame/EventChannelBtn', 'root Lobby EventChannelBtn control path');
ok(cstr(off(0x141efa650n)) === 'EventChannelBtn', 'root EventChannelBtn command name');
ok(relTarget(0x14123ccbfn, 0xe8) === 0x140029af0n, 'EventChannelBtn path string construction');
ok(relTarget(0x14123cccf, 0xe8) === 0x1416d72a0n, 'EventChannelBtn control lookup helper');
ok(hexAt(0x14123ccd4n, '48 89 86 c8 0e 00 00'), 'resolved EventChannelBtn control stored at CTRLobbyUI +0xEC8');
ok(hexAt(0x141242fb3n, '48 83 fb 0f'), 'onButtonClick matches 15-byte EventChannelBtn name');
ok(relTarget(0x141242fccn, 0xe8) === 0x141bd2fe8n, 'EventChannelBtn command-name comparison helper');
ok(hexAt(0x141242fean, '41 83 be 40 0f 00 00 09'), 'EventChannelBtn branch checks CTRLobbyUI state +0xF40 against 9');
ok(hexAt(0x141242ff2n, '0f 84 4e 0b 00 00'), 'state +0xF40 equal to 9 exits before opening selector');
ok(relTarget(0x141243015n, 0xe8) === 0x141244960n, 'EventChannelBtn branch clears competing Lobby overlays');
ok(hexAt(0x14124301an, 'ba 02 00 00 00'), 'EventChannelBtn branch requests selector wrapper mode 2');
ok(relTarget(0x141243026n, 0xe8) === 0x14122ea70n, 'EventChannelBtn branch activates selector wrapper');
ok(hexAt(0x141243037n, 'b2 01'), 'EventChannelBtn branch requests child selector build mode 1');
ok(relTarget(0x141243039n, 0xe8) === 0x1410620d0n, 'EventChannelBtn branch invokes child TypeID selector builder');

console.log(`PASS: ${checks.length} R188607 selector and EventChannelBtn checks`);
for (const label of checks) console.log(` - ${label}`);
