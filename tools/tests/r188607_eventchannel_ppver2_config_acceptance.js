'use strict';
const fs = require('fs');
const crypto = require('crypto');
const IMAGE_BASE = 0x140000000;
const exePath = process.argv[2];
const dataPath = process.argv[3];
if (!exePath || !dataPath) {
  console.error('Usage: node r188607_eventchannel_ppver2_config_acceptance.js <client.exe> <eventchannelppver2data.data> [stepreward.txt] [2025_atelier_lobby.gui] [itemlotterylvbtndlg.gui] [itemlotterybase.gui]');
  process.exit(2);
}
const exe = fs.readFileSync(exePath);
const data = fs.readFileSync(dataPath);
let checks = 0;
function ok(value, message) { if (!value) throw new Error(message); checks++; }
function sha(bytes, algorithm) { return crypto.createHash(algorithm).update(bytes).digest('hex'); }
function gitBlobSha(bytes) { return sha(Buffer.concat([Buffer.from('blob ' + bytes.length + '\0'), bytes]), 'sha1'); }
function decodeText(bytes) { return (bytes[0] === 0xff && bytes[1] === 0xfe ? bytes.toString('utf16le') : bytes.toString('utf8')).replace(/^\uFEFF/, ''); }
const sections = [];
const pe = exe.readUInt32LE(0x3c);
const count = exe.readUInt16LE(pe + 6);
const optionalSize = exe.readUInt16LE(pe + 20);
const sectionStart = pe + 24 + optionalSize;
for (let i = 0; i < count; i++) {
  const p = sectionStart + i * 40;
  sections.push({
    virtualSize: exe.readUInt32LE(p + 8),
    virtualAddress: exe.readUInt32LE(p + 12),
    rawSize: exe.readUInt32LE(p + 16),
    rawPointer: exe.readUInt32LE(p + 20)
  });
}
function fileOffset(va) {
  const rva = va - IMAGE_BASE;
  const s = sections.find(x => rva >= x.virtualAddress && rva < x.virtualAddress + Math.max(x.virtualSize, x.rawSize));
  if (!s) throw new Error('VA not in PE section: 0x' + va.toString(16));
  return s.rawPointer + rva - s.virtualAddress;
}
function bytesAt(va, n) { const p = fileOffset(va); return exe.subarray(p, p + n); }
function stringAt(va) { const p = fileOffset(va); let e = p; while (e < exe.length && exe[e] !== 0) e++; return exe.subarray(p, e).toString('latin1'); }
function callTarget(va) {
  const p = fileOffset(va);
  if (exe[p] !== 0xe8) throw new Error('Expected rel32 CALL at 0x' + va.toString(16));
  return va + 5 + exe.readInt32LE(p + 1);
}
function checkCall(at, target) { ok(callTarget(at) === target, 'CALL 0x' + at.toString(16) + ' must target 0x' + target.toString(16)); }
function checkBytes(at, expectedHex, label) {
  const expected = Buffer.from(expectedHex.replace(/\s+/g, ''), 'hex');
  ok(bytesAt(at, expected.length).equals(expected), label + ' bytes at 0x' + at.toString(16));
}
ok(sha(exe, 'sha256') === '9b7526b6b2bc49864e47cada8111c84923b9246c8d8ff4382358b241713057a4', 'Client EXE SHA-256 must match the analyzed R188607 image');
ok(gitBlobSha(data) === '554b99e1cdf11ab114a4cb92739d4beb857b9578', 'PPVer2 data Git blob SHA must match Research main');
const config = JSON.parse(decodeText(data));
ok(config.ActiveIndex === '3', 'ActiveIndex must remain the string selector "3"');
const active = config[config.ActiveIndex];
ok(!!active, 'ActiveIndex must resolve to a top-level record');
ok(active.GuiPrefix === 'gui3/2025_Atelier/Lobby/2025_Atelier_', 'record 3 must select the Atelier GUI prefix');
ok(active.HarvestType === 386, 'record 3 HarvestType must be 386');
ok(active.PuzzleKind === 37, 'record 3 PuzzleKind must be 37');
ok(active.PGNum === 87, 'record 3 PGNum must be 87');
const strings = [
  [0x141ce5dd8, 'script/EventChannel/EventChannelPPVer2Data.data'],
  [0x141ce5230, 'GuiPrefix'], [0x141ce5240, 'ActiveIndex'],
  [0x141ce5228, 'PGNum'], [0x141cd26a0, 'HarvestType'],
  [0x141ce5290, 'PuzzleKind'],
  [0x141ce5cf0, 'ItemLotteryLvBtnDlg.gui'],
  [0x141ce5f28, 'ItemLotteryBase.gui'],
  [0x141cd9be8, 'LotteryBtn'],
  [0x141ce4920, 'script/Content/pointgathering/EssenPointGathering_StepReward.txt'],
  [0x142928c30, '.?AVCTREventChannel_PPVer2MainDlg@@']
];
for (const [va, expected] of strings) ok(stringAt(va) === expected, 'Native string at 0x' + va.toString(16) + ' must equal ' + expected);
[
  [0x14016c2ed, 0x1402289a0], [0x14016c2f5, 0x140227e60],
  [0x140228a6f, 0x1418f2790], [0x140228ade, 0x141951940],
  [0x140228aea, 0x141950230], [0x140228b17, 0x141951940],
  [0x140228b39, 0x14194ffc0], [0x140228b5b, 0x141951940],
  [0x140228b67, 0x141950230], [0x140228b77, 0x14002f910],
  [0x140228bdb, 0x141951940], [0x140228be3, 0x1419503b0],
  [0x140228c00, 0x141951940], [0x140228c08, 0x1419503b0],
  [0x140228c25, 0x141951940], [0x140228c2d, 0x1419503b0],
  [0x14016f8db, 0x1402248c0], [0x1402249e1, 0x1400c46f0],
  [0x140222991, 0x1400c46f0]
].forEach(([at, target]) => checkCall(at, target));
checkBytes(0x140228b6c, '48 8d 8f b8 00 00 00', 'GuiPrefix storage address');
checkBytes(0x140228be8, '89 87 d8 00 00 00', 'HarvestType field write');
checkBytes(0x140228c0d, '89 87 dc 00 00 00', 'PuzzleKind field write');
checkBytes(0x140228c32, '89 87 e0 00 00 00', 'PGNum field write');
checkBytes(0x1402284aa, '41 3b 9d e0 00 00 00', 'StepReward fdPGNum comparison');
checkBytes(0x1402284b1, '74 4a', 'PGNum equality branch to matching-row processing');
if (process.argv[4]) {
  const step = fs.readFileSync(process.argv[4]);
  ok(gitBlobSha(step) === '983e19c83c04045d595c5dd2d9f76e038ca545b7', 'StepReward Git blob SHA must match Research main');
  const rows = decodeText(step).replace(/\r/g, '').split('\n').filter(line => /^87,/.test(line)).map(line => line.split(',').map(Number));
  const expected = [[87,50,12345],[87,100,12346],[87,150,12347],[87,200,12348],[87,250,12349],[87,300,12350],[87,350,12351],[87,400,12352],[87,450,12353],[87,500,12354],[87,600,12355]];
  ok(JSON.stringify(rows) === JSON.stringify(expected), 'PGNum87 must select the exact 11 fdPGNum/point/reward-group rows');
}
if (process.argv[5]) {
  const lobby = fs.readFileSync(process.argv[5]);
  ok(gitBlobSha(lobby) === '5282d6ebec169a4de6b76452642d3c81837b2216', 'Atelier Lobby GUI Git blob SHA must match Research main');
  ok((decodeText(lobby).match(/LotteryBtn/g) || []).length === 2, 'Atelier Lobby GUI must retain both LotteryBtn records');
}
if (process.argv[6]) {
  const lv = fs.readFileSync(process.argv[6]);
  ok(gitBlobSha(lv) === '57fcca8ae444b11812e8ff97a19ac6113d499cbf', 'Atelier ItemLotteryLvBtnDlg GUI Git blob SHA must match Research main');
  ok(decodeText(lv).includes('2025_Atelier_ItemLotteryLvBtnDlg'), 'Atelier ItemLotteryLvBtnDlg root name must match');
}
if (process.argv[7]) {
  const base = fs.readFileSync(process.argv[7]);
  ok(gitBlobSha(base) === 'baeb44e4c516c63ecd04a13de4acd08bbaea29c3', 'Atelier ItemLotteryBase GUI Git blob SHA must match Research main');
  ok(decodeText(base).includes('2025_Atelier_ItemLotteryBase'), 'Atelier ItemLotteryBase root name must match');
}
console.log('PASS: ' + checks + ' PPVer2 parser, ActiveIndex, field-map and resource-dispatch checks');
