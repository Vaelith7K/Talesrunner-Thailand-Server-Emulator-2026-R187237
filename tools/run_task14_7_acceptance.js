'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const cp = require('child_process');
const assert = require('assert/strict');
const crypto = require('crypto');
const walk = require('./explain_broad_mapping_walk');
const root = path.resolve(__dirname, '..');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'task14_7_'));
const csc = process.env.CSC || 'C:/Program Files (x86)/Microsoft Visual Studio/18/BuildTools/MSBuild/Current/Bin/Roslyn/csc.exe';
const flags = cp.execFileSync(process.execPath, [path.join(__dirname, 'approved_activation_set.js'), '--flags'], { encoding: 'utf8' }).trim().split(/\s+/);
const files = [
  'AgentServer/AgentServer/Conf.cs',
  'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs',
  'AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs',
  'AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs',
  'AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs',
  'AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs',
  'AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs',
  'tools/tests/AuthorizationArgs.cs',
  'tools/tests/Task14ShuRoutingAcceptance.cs',
];
const sources = files.map(file => ({ file, text: fs.readFileSync(path.join(root, file), 'utf8') }));
const currentChannel = Number(sources[1].text.match(/eServer_CHANNEL_INFO_REQ\s*=\s*(\d+)/)[1]);
const csv = fs.readFileSync(path.join(root, 'csv/trgame_unpacked_opcode.csv'), 'utf8');
assert.match(csv, /^1811,eServer_CHANNEL_INFO_REQ,/m);
assert.match(csv, /^1979,eServer_SHU_PROTOCOL,/m);
assert.equal([...sources[1].text.matchAll(/^\s*\w+\s*=\s*1811\s*,?/gm)].length, currentChannel === 1811 ? 1 : 0);
const results = [];
function execute(command, args, log) {
  const run = cp.spawnSync(command, args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  fs.writeFileSync(log, (run.stdout || '') + (run.stderr || ''), { flag: 'wx' });
  if (run.error) throw run.error;
  assert.equal(run.status, 0, 'failed command; see ' + log);
  return run.stdout;
}
function probe(label, channel) {
  const dir = path.join(scratch, label);
  fs.mkdirSync(dir);
  const copied = sources.map(({ file, text }) => {
    if (channel !== null) {
      if (file.endsWith('/Opcodes.cs')) text = text.replace(/eServer_CHANNEL_INFO_REQ\s*=\s*\d+/, 'eServer_CHANNEL_INFO_REQ = ' + channel);
      if (file.endsWith('/R187237OpcodeTable.cs')) text = text.replace(/new Entry\("eServer_CHANNEL_INFO_REQ", 1811, \d+\)/,
        'new Entry("eServer_CHANNEL_INFO_REQ", 1811, ' + channel + ')');
    }
    const target = path.join(dir, path.basename(file));
    fs.writeFileSync(target, text, { flag: 'wx' });
    return target;
  });
  const exe = path.join(dir, 'probe.exe');
  execute(csc, ['-nologo', '-target:exe', '-out:' + exe, ...copied], path.join(dir, 'compile.log'));
  const output = execute(exe, flags, path.join(dir, 'probe.log'));
  const maps = { RX: [], TX: [] };
  for (const m of output.matchAll(/^MAP (RX|TX) (\d+) (\d+)$/gm)) maps[m[1]].push([Number(m[2]), Number(m[3])]);
  const counts = output.match(/^COUNTS (\d+) (\d+) (\d+) (\d+)$/m).slice(1).map(Number);
  const summary = output.match(/^SUMMARY .+$/m)[0];
  channel = channel === null ? currentChannel : channel;
  for (const rx of [true, false]) {
    const entries = walk.entries.map(e => e.name === 'eServer_CHANNEL_INFO_REQ' ? { ...e, logical: channel } : e);
    const mirror = walk.walkWith(rx, entries, rx ? walk.appRx : walk.appTx, rx ? walk.demandRx : walk.demandTx);
    assert.deepEqual(maps[rx ? 'RX' : 'TX'], [...mirror.kept].sort((a, b) => a[0] - b[0]), label + ' compiled/mirror equality');
    assert.equal(counts[rx ? 2 : 3], mirror.excluded);
  }
  const result = { label, channel, counts, summary, maps };
  results.push(result);
  console.log(label + ': ' + summary + '; RX/TX kept/excluded ' + counts.join('/') + '; compiled/mirror equal');
  return result;
}
function dispatchProbe(opts) {
  const stripDefault = !!(opts && opts.stripDefault);
  const source = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Network.Connection/ClientConnection.cs'), 'utf8');
  const start = source.indexOf('case Opcodes.eServer_SHU_PROTOCOL:');
  const end = source.indexOf('case Opcodes.eServer_USERPOINT_VER2_REQ:', start);
  assert(start >= 0 && end > start);
  let block = source.slice(start, end);
  if (stripDefault) {
    const stripped = block.replace(/\n\t+default:[\s\S]*?\bbreak;/, '');
    assert.notEqual(stripped, block, 'the mutation control has no default arm to remove');
    block = stripped;
  }
  const handlers = [...block.matchAll(/ShuSystemHandle\.(Handle_Shu_\w+)\(this, packetReader, b\)/g)].map(m => m[1]);
  assert.equal(handlers.length, 13);
  const dir = path.join(scratch, stripDefault ? 'dispatch-control-no-default' : 'dispatch');
  fs.mkdirSync(dir);
  const harness = `using System;
using AgentServer.Structuring.Opcode;
using AgentServer.Network;
using LocalCommons.Logging;
using LocalCommons.Network;
namespace LocalCommons.Cryptography { public static class Encrypt {
public static byte[] DecryptByte(byte[] a, byte[] b, byte[] c) { throw new NotSupportedException("offline plaintext only"); }
} }
namespace LocalCommons.Logging { public static class Log {
public static string LastWarning;
public static void Warning(string format, params object[] args) { LastWarning = string.Format(format, args); }
} }
namespace AgentServer.Network { public static class CaptureRedactionPolicy {
public static string RedactAccount(string account) { return "user:<redacted>"; }
} }
public class Account { public string UserID; }
public class Probe {
public string Hit; public int HandlerOffset; public Account CurrentAccount;
public void Dispatch(PacketReader packetReader) {
byte b = 1; switch (Opcodes.eServer_SHU_PROTOCOL) { ${block} }
}
public static int Main() {
int checks=0;
int[] inners={1,3,5,9,10,11,12,13,14,15,16,19,20};
string[] names={${handlers.map(n => '"' + n + '"').join(',')}};
for(int i=0;i<inners.Length;i++) {
var bytes=new byte[12]; Array.Copy(BitConverter.GetBytes(inners[i]),0,bytes,2,4);
var p=new Probe(); var r=new PacketReader(bytes,2); LocalCommons.Logging.Log.LastWarning=null; p.Dispatch(r);
if(p.Hit!=names[i] || p.HandlerOffset!=2 || r.Offset!=2) return 1;
if(LocalCommons.Logging.Log.LastWarning!=null) return 4;
checks++;
}
/* The R187237 client is measured asking inner 22 and 23, which eShuProtocol never declares. They must reach an
   arm that leaves a trace and sends nothing, rather than disappearing the way they did before this repair. */
foreach(int inner in new[]{0,2,8,17,18,22,23,99,271,65551,-1}) {
var bytes=new byte[12]; Array.Copy(BitConverter.GetBytes(inner),0,bytes,2,4);
var p=new Probe(); var r=new PacketReader(bytes,2); LocalCommons.Logging.Log.LastWarning=null; p.Dispatch(r);
if(p.Hit!=null || r.Offset!=2) return 2;
string logged=LocalCommons.Logging.Log.LastWarning;
if(logged==null || !logged.StartsWith("Unhandled shu nested " + inner + " ") || !logged.Contains("redacted=yes")) return 5;
checks++;
}
var named=new Probe(); named.CurrentAccount=new Account{ UserID="SomeAccountId" };
var namedBytes=new byte[12]; Array.Copy(BitConverter.GetBytes(22),0,namedBytes,2,4);
var namedReader=new PacketReader(namedBytes,2); LocalCommons.Logging.Log.LastWarning=null; named.Dispatch(namedReader);
if(LocalCommons.Logging.Log.LastWarning.Contains("SomeAccountId")) return 6;
checks++;
for(int length=2;length<6;length++) {
var bytes=new byte[length]; if(length>2) bytes[2]=15;
var p=new Probe(); var r=new PacketReader(bytes,2); LocalCommons.Logging.Log.LastWarning=null; p.Dispatch(r);
if(p.Hit!=null || r.Offset!=2) return 3;
if(LocalCommons.Logging.Log.LastWarning!=null) return 7;
checks++;
}
Console.WriteLine("PASS " + checks + " extracted dispatch checks with production PacketReader; no handlers or database executed");
return 0;
}
}
public static class ShuSystemHandle {
${handlers.map(n => 'public static void ' + n + '(Probe p, PacketReader r, byte b) { p.Hit="' + n + '"; p.HandlerOffset=r.Offset; }').join('\n')}
}`;
  const file = path.join(dir, 'DispatchProbe.cs');
  fs.writeFileSync(file, harness, { flag: 'wx' });
  const exe = path.join(dir, 'dispatch.exe');
  execute(csc, ['-nologo', '-target:exe', '-out:' + exe, file,
    path.join(root, 'AgentServer/LocalCommons.Network/PacketReader.cs'),
    path.join(root, 'AgentServer/LocalCommons.Network/PacketWriter.cs'),
    path.join(root, 'AgentServer/AgentServer.Structuring.Opcode/eShuProtocol.cs'),
    path.join(root, 'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs')], path.join(dir, 'compile.log'));
  if (stripDefault) {
    const run = cp.spawnSync(exe, [], { cwd: root, encoding: 'utf8' });
    fs.writeFileSync(path.join(dir, 'probe.log'), (run.stdout || '') + (run.stderr || ''), { flag: 'wx' });
    assert.equal(run.status, 5, 'the no-default-arm control must be detected by the unhandled-inner check');
    console.log('dispatch control: removing the default arm is detected (exit 5)');
    return { control: 'no-default-arm detected at exit 5' };
  }
  const output = execute(exe, [], path.join(dir, 'probe.log'));
  console.log(output.trim());
  return { sourceSha256: crypto.createHash('sha256').update(source).digest('hex'), output: output.trim() };
}
const offlineShuStubs = `using System;
using System.Collections.Generic;
// Body-layout checks need stand-ins for unrelated framing and database dependencies.
namespace Force.Crc32 {
public static class Crc32Algorithm {
public static uint Compute(byte[] data, int index, int length) {
  throw new NotSupportedException("the probe reads NetPacket.ToArray bodies and never frames a packet");
}
} }
namespace LocalCommons.Cryptography {
public static class Encrypt {
public static byte[] newEncryptByte(byte[] key, byte[] xor, byte[] body) { throw new NotSupportedException("offline plaintext bodies only"); }
public static byte[] DecryptByte(byte[] key, byte[] xor, byte[] body) { throw new NotSupportedException("offline plaintext bodies only"); }
} }
namespace TRCommon {
public struct cpk_type {
private ushort value;
private cpk_type(ushort value) { this.value = value; }
public static implicit operator cpk_type(ushort value) { return new cpk_type(value); }
public static implicit operator cpk_type(int value) { return new cpk_type((ushort)value); }
public static implicit operator short(cpk_type value) { return (short)value.value; }
public static implicit operator ushort(cpk_type value) { return value.value; }
public static implicit operator int(cpk_type value) { return value.value; }
}
public static class ShopItemTable {
// Seed avatar kinds so the offline probe needs no database.
private static readonly Dictionary<int, ushort[]> shuAvatarKinds = new Dictionary<int, ushort[]> {
  { 4001, new ushort[] { 12, 11 } },
  { 4002, new ushort[] { 14, 21 } },
};
public static bool isShuItem(int avatarItemNum) { return shuAvatarKinds.ContainsKey(avatarItemNum); }
public static cpk_type getShuItemKind(int avatarItemNum) {
  ushort[] row; return shuAvatarKinds.TryGetValue(avatarItemNum, out row) ? row[1] : (ushort)65535;
}
public static cpk_type getShuItemCharacter(int avatarItemNum) {
  ushort[] row; return shuAvatarKinds.TryGetValue(avatarItemNum, out row) ? row[0] : (ushort)0;
}
} }
`;
function dataTruthProbe() {
  const files = [
    'AgentServer/LocalCommons.Network/PacketWriter.cs',
    'AgentServer/LocalCommons.Network/PacketReader.cs',
    'AgentServer/LocalCommons.Network/NetPacket.cs',
    'AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs',
    'AgentServer/AgentServer.Structuring.Opcode/eShuProtocol.cs',
    'AgentServer/AgentServer.Structuring.Shu/DBShuInfo.cs',
    'AgentServer/AgentServer.Structuring.Shu/ShuCharInfo.cs',
    'AgentServer/AgentServer.Structuring.Shu/ShuItemInfo.cs',
    'AgentServer/AgentServer.Structuring.Shu/ShuAvatarInfo.cs',
    'AgentServer/AgentServer.Structuring.Shu/ShuStatusInfo.cs',
    'AgentServer/AgentServer.Structuring.Shu/ShuEggInfo.cs',
    'AgentServer/AgentServer.Structuring.Shu/UserShuInfo.cs',
    'AgentServer/AgentServer.Packet.Send/ShuWire.cs',
    'AgentServer/AgentServer.Packet.Send/Shu_GetUserCharacterItemList.cs',
    'AgentServer/AgentServer.Packet.Send/Shu_HatchOK.cs',
    'tools/tests/Task14ShuDataTruthAcceptance.cs',
  ];
  const dir = path.join(scratch, 'data-truth');
  fs.mkdirSync(dir);
  const stub = path.join(dir, 'OfflineStubs.cs');
  fs.writeFileSync(stub, offlineShuStubs, { flag: 'wx' });
  const copied = files.map(file => path.join(root, file));
  const exe = path.join(dir, 'data-truth.exe');
  execute(csc, ['-nologo', '-target:exe', '-out:' + exe, ...copied, stub], path.join(dir, 'compile.log'));
  const run = cp.spawnSync(exe, ['--owner-authorized-offline-only'], { cwd: root, encoding: 'utf8' });
  const output = (run.stdout || '') + (run.stderr || '');
  fs.writeFileSync(path.join(dir, 'probe.log'), output, { flag: 'wx' });
  if (run.status !== 0) console.log(output);
  assert.equal(run.status, 0, 'Shu data-truth probe failed; see ' + path.join(dir, 'probe.log'));
  const summary = output.match(/^SUMMARY .+$/m)[0];
  console.log('data-truth: ' + summary);
  return { files, summary, output: output.trim() };
}
function extractBody(source, method) {
  const start = source.indexOf('public static void ' + method + '(');
  if (start < 0) return null;
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return null;
}
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
}
function fabricationProbe() {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const targets = [
    { file: 'AgentServer/AgentServer.Packet.Send/ShuWire.cs', forbidden: [
      [/"Shu"\s*\+/, 'synthetic Shu<itemID> name'],
      [/vals\[\d\]\s*<=\s*0/, 'status substituted when the row says zero'],
      [/=\s*240\b/, 'fabricated satiety default'],
      [/=\s*1000\b/, 'fabricated friendship default'],
    ] },
    { file: 'AgentServer/AgentServer.Packet.Send/Shu_GetUserCharacterItemList.cs', forbidden: [
      [/> 20\b/, 'hard MP ceiling of 20'],
      [/\bstate\s*=\s*1\b/, 'forced selected state'],
      [/anySelected/, 'invented selection flag'],
    ] },
    { file: 'AgentServer/AgentServer.Packet.Send/Shu_HatchOK.cs', forbidden: [
      [/\bNow\s*\(\s*\)/, 'invented egg timestamp'],
      [/\bcount\s*=\s*1\b/, 'invented egg stack'],
      [/ns\.Write\(0L\)/, 'placeholder egg record'],
    ] },
    { file: 'AgentServer/AgentServer.Packet/ShuSystemHandle.cs', forbidden: [
      [/\b(remainMP|fdMP)\s*>\s*20\b/, 'hard MP ceiling of 20'],
      [/CommandText\s*=\s*"[^"]*\b(INSERT|UPDATE|DELETE|DROP|ALTER)\b/i, 'inline DML instead of a named procedure'],
    ] },
    { file: 'AgentServer/AgentServer.Packet.Send/LoginUserInfo.cs', forbidden: [
      [/shuMP\s*>\s*20\b/, 'hard MP ceiling of 20'],
    ] },
  ];
  const gates = [
    { handler: 'Handle_Shu_Hatch', guard: 'Shu_Hatch', ack: 'Shu_HatchOK' },
    { handler: 'Handle_Shu_ChangeCurrentShu', guard: 'ChangeCurrentShu', ack: 'Shu_ChangeCurrentShu' },
    { handler: 'Handle_Shu_ManagerAction', guard: 'ManagerAction', ack: 'Shu_ManagerAction' },
    { handler: 'Handle_Shu_ChangeAvatarInfo', guard: 'ChangeAvatarInfo', ack: 'Shu_ChangeAvatarInfo' },
    { handler: 'Handle_Shu_ChangeName', guard: 'ChangeName', ack: 'Shu_ChangeNameOK' },
    { handler: 'Handle_Shu_GetGift', guard: 'GetGift', ack: 'Shu_GetGiftOK' },
    { handler: 'Handle_Shu_UseItem', guard: 'UseItem', ack: 'Shu_UseItem(' },
  ];
  let checks = 0;
  let failures = 0;
  const record = (passed, name) => {
    checks++;
    if (!passed) failures++;
    console.log((passed ? 'PASS ' : 'FAIL ') + name);
  };
  for (const target of targets) {
    const text = stripComments(read(target.file));
    for (const [pattern, label] of target.forbidden) record(!pattern.test(text), target.file + ': no ' + label);
  }
  const handlerSource = read('AgentServer/AgentServer.Packet/ShuSystemHandle.cs');
  for (const gate of gates) {
    const body = extractBody(handlerSource, gate.handler);
    record(body !== null, gate.handler + ': body located for the gate check');
    if (!body) continue;
    const guardAt = body.search(new RegExp('if\\s*\\(!?\\s*' + gate.guard + '\\('));
    record(guardAt >= 0, gate.handler + ': replies depend on the stored-procedure result');
    const ackAt = body.indexOf('new ' + gate.ack);
    record(guardAt >= 0 && ackAt > guardAt, gate.handler + ': ' + gate.ack.replace(/\($/, '') + ' follows the gate');
  }
  const useItemBody = extractBody(handlerSource, 'Handle_Shu_UseItem');
  record(/else\s*\{[^}]*Shu_UseItemFail/.test(useItemBody || ''), 'Handle_Shu_UseItem: a rejected use gets an explicit failure reply');
  const shared = [
    ['AgentServer/AgentServer.Packet.Send/LoginUserInfo.cs', /ShuSystemHandle\.ClampShuMp/],
    ['AgentServer/AgentServer.Holders/LoginTrafficManager.cs', /ShuSystemHandle\.ClampShuMp/],
  ];
  for (const [file, pattern] of shared) record(pattern.test(read(file)), file + ': MP clamp shared with the Shu handler, not re-derived');
  const summary = 'SUMMARY ' + checks + ' checks; ' + failures + ' failures';
  console.log('fabrication-guards: ' + summary);
  assert.equal(failures, 0, 'fabrication guards failed');
  return { checks, failures, summary };
}
/* The census is the artifact the owner reads as the Shu verdict, and for the F-* rows it had been restating the
   pre-14.7 source in the present tense: "850 has no TX entry", "nothing maps it", and an F-answer that counted
   replies on raw 850 and concluded no Shu serializer had answered - in a corpus whose own breakdown lists 12
   replies on 1979. Those notes now come from the shipped walk, so this probe pins the artifact to that walk:
   it fails if the generator hardcodes the numbers back, and it fails if the rendered rows disagree with what
   Tx.Resolve / Rx.Resolve actually return. */
function instrumentProbe() {
  const gen = fs.readFileSync(path.join(root, 'tools/gen_task14_live_findings_census.js'), 'utf8');
  const censusPath = path.join(root, 'reports/Task14/evidence/Task14_live_findings_census_post_task14_7.tsv');
  const lines = fs.readFileSync(censusPath, 'utf8').split(/\r?\n/);
  const rx = walk.rxKept.get(1979);
  const tx = walk.txKept.get(850);
  const rowOf = (kind, subject) => lines.find(l => l.startsWith(kind + '\t') && l.includes(subject)) || '';
  const fields = (line) => line.split('\t');
  let checks = 0;
  let failures = 0;
  const record = (passed, name) => {
    checks++;
    if (!passed) failures++;
    console.log((passed ? 'PASS ' : 'FAIL ') + name);
  };
  record(rx !== undefined && tx !== undefined, 'the shipped walk keeps both Shu directions (RX 1979->' + rx + ', TX 850->' + tx + ')');
  record(/walk\.rxKept\.get\(1979\)/.test(gen), 'census generator reads the Shu RX decision from the walk');
  record(/walk\.txKept\.get\(850\)/.test(gen), 'census generator reads the Shu reply wire from the walk');
  record(!/answers on raw 850/.test(gen), 'census generator no longer hardcodes 850 as the Shu reply wire');
  record(!/850 has no TX entry/.test(gen), 'census generator no longer claims logical 850 has no TX entry');
  record(!/nothing maps it/.test(gen), 'census generator no longer claims raw 1979 arrives unmapped');
  const fRx = rowOf('F-wire-RX', '1979->1979');
  const fTx = rowOf('F-wire-TX', '850->850');
  const fAnswer = rowOf('F-answer', 'reply that follows');
  const fChannel = rowOf('F-cost-channel', '1811->1979');
  record(fRx !== '' && fTx !== '' && fAnswer !== '' && fChannel !== '', 'the four F-* Shu rows are present in the rendered census');
  record(fRx.includes('RX 1979->' + rx + ' today'), 'F-wire-RX states the walk RX decision the resolvers actually return');
  record(fTx.includes('TX 850->' + tx + ' today'), 'F-wire-TX states the walk TX decision the resolvers actually return');
  record(fChannel.includes('1811->1811 in the shipped table now'),
    'F-cost-channel states that the channel-info pair it measures is history, not a standing casualty');
  record(fAnswer.includes('logical 850 (' + tx + ')'), 'F-answer judges the wire the shipped walk keeps, not a copied number');
  const breakdown = (fAnswer.split('\t').pop() || '').split(' | ')[0].split('; ');
  const onWire = breakdown.reduce((sum, part) => {
    const m = part.match(/^(\d+)x raw=(\d+) /);
    return m && Number(m[2]) === tx ? sum + Number(m[1]) : sum;
  }, 0);
  const claimed = Number((fAnswer.match(/(\d+) of (\d+) requests answered on it/) || [])[1]);
  const totalRows = Number(fields(fAnswer)[2]);
  record(onWire === claimed && claimed > 0,
    'F-answer\'s own breakdown supports its verdict: ' + onWire + ' replies on ' + tx + ' across ' + totalRows + ' requests');
  const demand716 = rowOf('A-demand-TX', '716->1408');
  const demandRows = Number(fields(demand716)[3]);
  record(!(demandRows > 0 && /0 rows here is expected/.test(demand716)),
    'a demand row with ' + demandRows + ' register rows does not claim it carries none');
  const summary = 'SUMMARY ' + checks + ' checks; ' + failures + ' failures';
  console.log('census-instrument: ' + summary);
  assert.equal(failures, 0, 'census instrument checks failed');
  return { checks, failures, summary };
}
try {
  const baseline = probe('legacy-channel-1979', 1979);
  const native = probe('native-channel-1811', 1811);
  const free = probe('candidate-channel-1961', 1961);
  const control = probe('collision-control-815', 815);
  const current = probe('current-production', null);
  for (const result of results) {
    result.diff = {};
    for (const dir of ['RX', 'TX']) {
      const rekey = ([k, v]) => dir === 'RX'
        ? [k, k === 1811 && v === 1979 ? result.channel : v]
        : [k === 1979 && v === 1811 ? result.channel : k, v];
      const before = baseline.maps[dir].map(rekey);
      const after = new Map(result.maps[dir]);
      const lost = before.filter(([k, v]) => k !== v && after.get(k) !== v);
      const gained = result.maps[dir].filter(([k, v]) => !before.some(([a, b]) => a === k && b === v));
      result.diff[dir] = { lost, gained };
    }
  }
  for (const result of [native, free]) {
    assert.deepEqual(result.diff.RX, { lost: [], gained: [[1979, 850]] });
    assert.deepEqual(result.diff.TX, { lost: [], gained: [[850, 1979]] });
  }
  // Re-measured from these probes on 2026-11-18, after Task 14.8 put three item-answer demands into the TX
  // side: production keeps RX 470 / TX 471 and excludes 164 / 162. The candidate channel adds one pair per
  // direction on top of that, so the delta this check is actually about (free buys two routes, native pays
  // nothing) is unchanged.
  assert.deepEqual(native.counts, [470, 471, 164, 162]);
  assert.deepEqual(free.counts, [471, 472, 164, 162]);
  assert.deepEqual(control.diff.TX.lost, [[815, 1811]]);
  assert(control.maps.TX.some(([k, v]) => k === 815 && v === 377));
  for (const rx of [true, false]) {
    const entries = walk.entries.map(e => e.name === 'eServer_CHANNEL_INFO_REQ' ? { ...e, logical: 1979 } : e);
    const base = walk.walkWith(rx, entries, rx ? walk.appRx : walk.appTx, rx ? walk.demandRx : walk.demandTx);
    const seed = walk.walkWith(rx, entries, rx ? walk.appRx : walk.appTx, rx ? walk.demandRx : walk.demandTx, [rx ? [1979, 850] : [850, 1979]]);
    const lost = [...base.kept].filter(([k, v]) => seed.kept.get(k) !== v);
    assert.deepEqual(lost, [rx ? [1811, 1979] : [1979, 1811]]);
  }
  const candidatesOnly = process.argv.includes('--candidates-only');
  if (!candidatesOnly) {
    assert.equal(currentChannel, 1811, 'production must use evidence-backed native channel identity');
    assert.deepEqual(current.maps, native.maps);
  }
  for (const { file, text } of sources) assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), text, 'source changed during verification: ' + file);
  const evidence = {
    generatedUtc: new Date().toISOString(), candidatesOnly, dispatch: dispatchProbe(),
    dispatchControl: dispatchProbe({ stripDefault: true }),
    dataTruth: dataTruthProbe(), fabricationGuards: fabricationProbe(), censusInstrument: instrumentProbe(),
    sourceHashes: sources.map(({ file, text }) => ({ file, sha256: crypto.createHash('sha256').update(text).digest('hex') })),
    results,
  };
  fs.writeFileSync(path.join(scratch, 'routing-evidence.json'), JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
  console.log('PASS complete-map comparison; only Shu gained, channel native identity retained; 815 and demand-only losses detected');
  console.log('Evidence: ' + path.join(scratch, 'routing-evidence.json'));
} catch (error) {
  console.error(error.stack);
  console.error('Scratch retained: ' + scratch);
  process.exitCode = 1;
}
