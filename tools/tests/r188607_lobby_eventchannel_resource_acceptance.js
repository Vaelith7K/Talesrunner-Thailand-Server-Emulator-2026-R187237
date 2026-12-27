#!/usr/bin/env node
'use strict';

// Static resource regression for the R188607 Lobby Event Channel UI.
// Usage: node r188607_lobby_eventchannel_resource_acceptance.js <lobby.gui> <lobbychanneldlgevent.gui>
const fs = require('node:fs');
const crypto = require('node:crypto');
const EXPECTED = [
  { arg: 2, label: 'gui/lobby/lobby.gui', blob: 'e953f3c82345410055149b2c73b13e2387805e8d', name: 'EventChannelBtn', offsets: [2363, 51103] },
  { arg: 3, label: 'gui/lobby/lobbychanneldlgevent.gui', blob: 'c6f99c6b7d252cec8d447a76006545c7e796928c', name: '2025Atelier', offsets: [19207, 33651] },
];
const checks = [];
function ok(condition, label) { if (!condition) throw new Error('FAIL: ' + label); checks.push(label); }
function findAll(buf, text) {
  const needle = Buffer.from(text, 'ascii'), out = [];
  for (let i = 0; i <= buf.length - needle.length; i++)
    if (buf.subarray(i, i + needle.length).equals(needle)) out.push(i);
  return out;
}
function gitBlobSha(buf) {
  return crypto.createHash('sha1')
    .update(Buffer.from('blob ' + buf.length + '\0', 'ascii'))
    .update(buf).digest('hex');
}
function isImageButtonRecord(buf, nameOffset, name) {
  const nameLengthAt = nameOffset - 2;
  const typeLengthAt = nameLengthAt - 2 - Buffer.byteLength('ImageButton') - 2;
  if (typeLengthAt < 0) return false;
  return buf.readUInt16LE(nameLengthAt) === Buffer.byteLength(name) &&
    buf.readUInt16LE(typeLengthAt) === Buffer.byteLength('ImageButton') &&
    buf.subarray(typeLengthAt + 2, nameLengthAt - 2).toString('ascii') === 'ImageButton';
}
if (process.argv.length !== 4) {
  console.error('Usage: node r188607_lobby_eventchannel_resource_acceptance.js <lobby.gui> <lobbychanneldlgevent.gui>');
  process.exit(2);
}
for (const item of EXPECTED) {
  const buf = fs.readFileSync(process.argv[item.arg]);
  const found = findAll(buf, item.name);
  ok(gitBlobSha(buf) === item.blob, item.label + ' exact Git blob SHA');
  ok(found.length === item.offsets.length, item.label + ' exact control-name occurrence count');
  ok(found.every((offset, i) => offset === item.offsets[i]), item.label + ' exact control-name offsets');
  ok(found.every(offset => isImageButtonRecord(buf, offset, item.name)), item.label + ' ImageButton type/name records');
}
console.log('PASS: ' + checks.length + ' R188607 Lobby Event Channel resource checks');
for (const label of checks) console.log(' - ' + label);
