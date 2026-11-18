#!/usr/bin/env node
// Task 14.8-E — the executed walk A/B.
//
// The Owner's directive: "Do not merely list suspicious functions. Demonstrate the actual behavioral
// differences between the original and current implementations." In the equipment lifecycle the one site
// where the original source and this tree disagree about what to do with the same bytes is
// MyRoomHandle.ReadCharSettingPartPairs: the root commit clamps a declared count that does not fit the
// buffer and walks anyway, this tree's guard refuses. So this generator
//
//   1. extracts BOTH bodies verbatim — the original from `git show 1ee6667:AgentServer/AgentServer.Packet/
//      MyRoomHandle.cs`, the current from the working tree — and pastes each into its own method, so the
//      code under test is the shipped text and not a re-implementation of it,
//   2. reads the Owner's own retained SaveCharSetting requests out of bin/Logs/Agent/protocol_dump.tsv* as
//      TEXT (no database, no socket, no client, no server) and embeds them as bytes in the harness,
//   3. emits a C# program that replays the handler's prologue (MyRoomHandle.cs:62-118 — the same read
//      order and the same Conf.AvatarDyePadBytes) for each frame and then runs each extracted body over
//      that cursor, printing where each variant left the cursor and the (slot -> kind) map it handed on.
//
// The prologue replay is what pins the offsets: nothing here hard-codes 369/373, the harness arrives there
// by reading the way the shipped handler reads, and it prints the offset it landed on. The runner then
// compares the declared/bytesLeft/capacity triple that comes out of the extracted guard against the same
// triple the running server already wrote in bin/Logs/Agent/Warning/*.log. If those agree, the harness is
// standing where the server stood.
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const repo = path.resolve(__dirname, '..');
const outDir = process.argv[2];
if (!outDir) {
  console.error('usage: node tools/task14_8e_gen_walk_ab.js <output-dir>');
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });

const REL = 'AgentServer/AgentServer.Packet/MyRoomHandle.cs';
const CONF_REL = 'AgentServer/AgentServer/Conf.cs';
const SIG = 'private static void ReadCharSettingPartPairs(PacketReader reader, AvatarInfo parts, Dictionary<cpk_type, cpk_type> map)';

function fail(msg) {
  console.error('FATAL: ' + msg);
  process.exit(1);
}

function methodBody(text, label) {
  const i = text.indexOf(SIG);
  if (i < 0) fail(label + ': no ReadCharSettingPartPairs with the expected signature, so this instrument is pointed at the wrong text.');
  let j = text.indexOf('{', i);
  const from = j;
  let depth = 0;
  let started = false;
  for (; j < text.length; j++) {
    if (text[j] === '{') { depth++; started = true; }
    else if (text[j] === '}') { depth--; if (started && depth === 0) { j++; break; } }
  }
  if (!started || depth !== 0) fail(label + ': brace scan did not close the method body.');
  return text.slice(from, j);
}

function dyePad(text, label) {
  const m = /public const int AvatarDyePadBytes = (\d+);/.exec(text);
  if (!m) fail(label + ': no AvatarDyePadBytes found.');
  return Number(m[1]);
}

const originalSrc = cp.execSync('git show 1ee6667:' + REL, { cwd: repo, maxBuffer: 1 << 28 }).toString('utf8');
const currentSrc = fs.readFileSync(path.join(repo, REL), 'utf8');
const originalConf = cp.execSync('git show 1ee6667:' + CONF_REL, { cwd: repo, maxBuffer: 1 << 28 }).toString('utf8');
const currentConf = fs.readFileSync(path.join(repo, CONF_REL), 'utf8');

const bodyOld = methodBody(originalSrc, 'baseline 1ee6667');
const bodyNew = methodBody(currentSrc, 'working tree');
if (bodyOld === bodyNew) fail('the original and current ReadCharSettingPartPairs bodies are identical, so this instrument has nothing to compare. Re-point it before trusting its table.');

const padOld = dyePad(originalConf, 'baseline Conf.cs');
const padNew = dyePad(currentConf, 'current Conf.cs');
if (padOld !== padNew) fail('AvatarDyePadBytes differs between the trees (' + padOld + ' vs ' + padNew + '); the prologue replay would need one reader per tree.');

// geometry both trees agree on, derived from the handler reads rather than assumed
const READER_START = 4;                       // the reader starts after opcode u16 + inner u16
const HALF = 15 * 2 + 7 * 2 + 1 * 2 + padNew; // item parts, game accessories, EF item, dye pad
const AVATAR_WALK = READER_START + 8 + 2 * HALF + 5; // after int64, both halves, mode, skip byte, 3 change flags
const COSTUME_WALK = AVATAR_WALK + 4;
const MIN_BYTES = COSTUME_WALK + 4;

// ---------------------------------------------------------------- the Owner's frames, as text
function hexToBytes(s) {
  s = (s || '').trim().replace(/-/g, '');
  if (!/^[0-9A-Fa-f]*$/.test(s) || s.length % 2 || s.length === 0) return null;
  return Buffer.from(s, 'hex');
}
const le16 = (b, i) => (i + 2 <= b.length ? b[i] | (b[i + 1] << 8) : 0);

const dumpDir = path.join(repo, 'bin/Logs/Agent');
const dumpFiles = fs
  .readdirSync(dumpDir)
  .filter((n) => /^protocol_dump\.tsv(\.\d+)?$/.test(n))
  .sort((a, b) => (a === 'protocol_dump.tsv' ? -1 : b === 'protocol_dump.tsv' ? 1 : a.localeCompare(b)));

const frames = [];
let scanned = 0;
let noHex = 0;
let tooShort = 0;
for (const f of dumpFiles) {
  const lines = fs.readFileSync(path.join(dumpDir, f), 'utf8').split('\n');
  const hdr = (lines[0] || '').split('\t');
  const at = (row, name) => row[hdr.indexOf(name)];
  for (const raw of lines.slice(1)) {
    const c = raw.split('\t');
    if (c.length < hdr.length) continue;
    if (at(c, 'dir') !== 'C->S') continue;
    if (at(c, 'raw_opcode') !== '1299' || at(c, 'inner_raw_unresolved') !== '11') continue;
    scanned++;
    const b = hexToBytes(at(c, 'hex'));
    if (!b) { noHex++; continue; }
    if (b.length < MIN_BYTES) { tooShort++; continue; }
    const real = [];
    const cos = [];
    for (let i = 0; i < 15; i++) real.push(le16(b, READER_START + 8 + i * 2));
    for (let i = 0; i < 15; i++) cos.push(le16(b, READER_START + 8 + HALF + i * 2));
    frames.push({
      id: frames.length + 1,
      file: f,
      time: at(c, 'timestamp_utc') || at(c, 'time') || '',
      conn: at(c, 'connection_id') || '',
      len: b.length,
      mode: le16(b, READER_START + 8 + 2 * HALF) & 0xff,
      declaredAvatar: b.readInt32LE(AVATAR_WALK),
      declaredCostume: b.readInt32LE(COSTUME_WALK),
      capacityAvatar: Math.floor((b.length - (AVATAR_WALK + 4)) / 4),
      capacityCostume: Math.floor((b.length - (COSTUME_WALK + 4)) / 4),
      real,
      cos,
      b64: b.toString('base64'),
    });
  }
}
if (frames.length === 0) fail('no SaveCharSetting request with a retained body long enough to hold both count fields was found in the dumps; the walk A/B would have no real input, and a synthetic one is not the Owner request.');

// ---------------------------------------------------------------- emitted harness
const L = [];
const put = (s) => L.push(s);
put('// GENERATED by tools/task14_8e_gen_walk_ab.js - do not edit, do not hand-correct.');
put('// Task 14.8-E executed walk A/B over the Owner own SaveCharSetting requests.');
put('//');
put('//   ORIGINAL body = git show 1ee6667:' + REL);
put('//   CURRENT  body = working tree     ' + REL);
put('//   frames        = bin/Logs/Agent/protocol_dump.tsv* rows C->S raw 1299 inner 11, copied as bytes');
put('//   dye pad       = Conf.AvatarDyePadBytes = ' + padNew + ' (measured identical in both trees)');
put('//   geometry      = reader start ' + READER_START + ', avatar count field ' + AVATAR_WALK + ', costume count field ' + COSTUME_WALK +
  ', each derived by replaying the handler reads, none assumed.');
put('// Nothing here opens a socket, a client, a server or a database.');
put('using System;');
put('using System.Collections.Generic;');
put('using System.Globalization;');
put('using LocalCommons.Network;');
put('using TRCommon;');
put('');
put('namespace Harness');
put('{');
put('\t// Stand-in for the Serilog static the extracted body calls, so a refusal is countable.');
put('\tinternal static class Log');
put('\t{');
put('\t\tprivate static readonly List<string> lines = new List<string>();');
put('');
put('\t\tpublic static void Reset() { lines.Clear(); }');
put('');
put('\t\tpublic static void Warning(string format, params object[] args)');
put('\t\t{');
put('\t\t\ttry');
put('\t\t\t{');
put('\t\t\t\tlines.Add(string.Format(CultureInfo.InvariantCulture, format, args));');
put('\t\t\t}');
put('\t\t\tcatch (Exception ex) { lines.Add("format-error " + ex.Message); }');
put('\t\t}');
put('');
put('\t\tpublic static string FirstRefusal');
put('\t\t{');
put('\t\t\tget');
put('\t\t\t{');
put('\t\t\t\tforeach (string s in lines)');
put('\t\t\t\t{');
put('\t\t\t\t\tif (s.StartsWith("SaveCharSetting part-list layout not understood")) { return s; }');
put('\t\t\t\t}');
put('\t\t\t\treturn "-";');
put('\t\t\t}');
put('\t\t}');
put('\t}');
put('');
put('}');
put('');
put('// The extracted bodies name PacketReader unqualified, exactly the way MyRoomHandle.cs names it,');
put('// so the shim has to live in the shipped namespace rather than next to the harness.');
put('namespace LocalCommons.Network');
put('{');
put('\t// Members used by the replay and the extracted bodies, copied line-for-line out of');
put('\t// AgentServer/LocalCommons.Network/PacketReader.cs so every read is the shipped endianness:');
put('\t// ReadUInt16 is big-endian there while ReadLEUInt16 and ReadLEInt32 are little-endian.');
put('\tinternal sealed class PacketReader');
put('\t{');
put('\t\tprivate readonly byte[] m_Data;');
put('\t\tprivate readonly int m_Size;');
put('\t\tprivate int m_Index;');
put('');
put('\t\tpublic PacketReader(byte[] data, int offset)');
put('\t\t{');
put('\t\t\tm_Data = data;');
put('\t\t\tm_Size = (m_Data != null) ? data.Length : 0;');
put('\t\t\tm_Index = offset;');
put('\t\t}');
put('');
put('\t\tpublic int Offset');
put('\t\t{');
put('\t\t\tget { return m_Index; }');
put('\t\t\tset { m_Index = value; }');
put('\t\t}');
put('');
put('\t\tpublic int Remaining { get { return m_Size - m_Index; } }');
put('');
put('\t\tpublic ushort ReadUInt16()');
put('\t\t{');
put('\t\t\tif (m_Index + 2 > m_Size) { return 0; }');
put('\t\t\treturn (ushort)((m_Data[m_Index++] << 8) | m_Data[m_Index++]);');
put('\t\t}');
put('');
put('\t\tpublic bool ReadBoolean()');
put('\t\t{');
put('\t\t\tif (m_Index + 1 > m_Size) { return false; }');
put('\t\t\treturn m_Data[m_Index++] != 0;');
put('\t\t}');
put('');
put('\t\tpublic ushort ReadLEUInt16()');
put('\t\t{');
put('\t\t\tif (m_Index + 2 > m_Size) { return 0; }');
put('\t\t\tushort result = BitConverter.ToUInt16(m_Data, m_Index);');
put('\t\t\tm_Index += 2;');
put('\t\t\treturn result;');
put('\t\t}');
put('');
put('\t\tpublic int ReadLEInt32()');
put('\t\t{');
put('\t\t\tif (m_Index + 4 > m_Size) { return 0; }');
put('\t\t\tint result = BitConverter.ToInt32(m_Data, m_Index);');
put('\t\t\tm_Index += 4;');
put('\t\t\treturn result;');
put('\t\t}');
put('');
put('\t\tpublic long ReadLEInt64()');
put('\t\t{');
put('\t\t\tif (m_Index + 8 > m_Size) { return 0L; }');
put('\t\t\tlong result = BitConverter.ToInt64(m_Data, m_Index);');
put('\t\t\tm_Index += 8;');
put('\t\t\treturn result;');
put('\t\t}');
put('\t}');
put('}');
put('');
put('namespace Harness');
put('{');
put('\tinternal static class Extracted');
put('\t{');
put('\t\t// ---- ORIGINAL, git show 1ee6667:' + REL + ' - verbatim ----');
put('\t\tpublic static void Original(PacketReader reader, AvatarInfo parts, Dictionary<cpk_type, cpk_type> map)');
for (const line of bodyOld.split('\n')) put('\t\t' + line.replace(/\r/g, ''));
put('');
put('\t\t// ---- CURRENT, working tree ' + REL + ' - verbatim ----');
put('\t\tpublic static void Guarded(PacketReader reader, AvatarInfo parts, Dictionary<cpk_type, cpk_type> map)');
for (const line of bodyNew.split('\n')) put('\t\t' + line.replace(/\r/g, ''));
put('\t}');
put('');
put('\tinternal static class Program');
put('\t{');
put('\t\tprivate const int ReaderStart = ' + READER_START + ';');
put('\t\tprivate const int DyePad = ' + padNew + ';');
put('\t\tprivate const int HalfBytes = 15 * 2 + 7 * 2 + 1 * 2 + DyePad;');
put('\t\tprivate const int AvatarWalkAt = ReaderStart + 8 + 2 * HalfBytes + 5;');
put('\t\tprivate const int CostumeWalkAt = AvatarWalkAt + 4;');
put('');
put('\t\t// id|file|timestamp_utc|connection_id|base64(frame bytes), one entry per Owner request.');
put('\t\tprivate static readonly string[] Raw =');
put('\t\t{');
for (const f of frames) put('\t\t\t"' + f.id + '|' + f.file + '|' + f.time + '|' + f.conn + '|' + f.b64 + '",');
put('\t\t};');
put('');
put('\t\t// MyRoomHandle.cs:62-118, same read order: int64, real half, dye pad, costume half, dye pad,');
put('\t\t// costume mode byte, one skipped byte, three change flags. The change flags are read and');
put('\t\t// dropped exactly as the shipped handler drops them.');
put('\t\tprivate static PacketReader Replay(byte[] frame, out AvatarInfo real, out AvatarInfo costume, out bool useCostume)');
put('\t\t{');
put('\t\t\tPacketReader reader = new PacketReader(frame, ReaderStart);');
put('\t\t\treal = new AvatarInfo();');
put('\t\t\tcostume = new AvatarInfo();');
put('\t\t\tuseCostume = false;');
put('\t\t\treader.ReadLEInt64();');
put('\t\t\tfor (int i = 0; i < 15; i++) { real.m_nItemPartArry[i] = reader.ReadLEUInt16(); }');
put('\t\t\tfor (int j = 0; j < 7; j++) { real.m_nGameAccArry[j] = reader.ReadLEUInt16(); }');
put('\t\t\tfor (int k = 0; k < 1; k++) { real.m_nEFItemArry[k] = reader.ReadLEUInt16(); }');
put('\t\t\treader.Offset += DyePad;');
put('\t\t\tfor (int l = 0; l < 15; l++) { costume.m_nItemPartArry[l] = reader.ReadLEUInt16(); }');
put('\t\t\tfor (int m = 0; m < 7; m++) { costume.m_nGameAccArry[m] = reader.ReadLEUInt16(); }');
put('\t\t\tfor (int n = 0; n < 1; n++) { costume.m_nEFItemArry[n] = reader.ReadLEUInt16(); }');
put('\t\t\treader.Offset += DyePad;');
put('\t\t\tif (reader.Remaining > 0) { useCostume = reader.ReadBoolean(); }');
put('\t\t\tif (reader.Remaining > 0) { reader.Offset++; }');
put('\t\t\tfor (int q = 0; q < 3; q++) { if (reader.Remaining > 0) { reader.ReadBoolean(); } }');
put('\t\t\treturn reader;');
put('\t\t}');
put('');
put('\t\tprivate static string Key(cpk_type k) { return ((int)(ushort)k).ToString(CultureInfo.InvariantCulture); }');
put('');
put('\t\tprivate static string Map(Dictionary<cpk_type, cpk_type> map)');
put('\t\t{');
put('\t\t\tList<string> items = new List<string>();');
put('\t\t\tforeach (KeyValuePair<cpk_type, cpk_type> kv in map) { items.Add(Key(kv.Key) + ":" + Key(kv.Value)); }');
put('\t\t\titems.Sort();');
put('\t\t\treturn items.Count == 0 ? "-" : string.Join(",", items.ToArray());');
put('\t\t}');
put('');
put('\t\tprivate static int Main()');
put('\t\t{');
put('\t\t\tConsole.WriteLine("8E-WALK frames=" + Raw.Length + " dyePad=" + DyePad + " readerStart=" + ReaderStart + " avatarCountField=" + AvatarWalkAt + " costumeCountField=" + CostumeWalkAt);');
put('\t\t\tint refusalFramesOrig = 0, refusalFramesCur = 0, pairsOrig = 0, pairsCur = 0;');
put('\t\t\tint framesDiffer = 0, framesOrigOnly = 0, offsetOk = 0, offsetBad = 0, misalignedCostumeWalkOrig = 0;');
put('\t\t\tforeach (string entry in Raw)');
put('\t\t\t{');
put("\t\t\t\tstring[] c = entry.Split('|');");
put('\t\t\t\tbyte[] frame = Convert.FromBase64String(c[4]);');
put('\t\t\t\tstring label = "frame=" + c[0] + " file=" + c[1] + " ts=" + c[2] + " conn=" + c[3] + " len=" + frame.Length;');
put('\t\t\t\tint declaredAvatar = BitConverter.ToInt32(frame, AvatarWalkAt);');
put('\t\t\t\tint declaredCostume = BitConverter.ToInt32(frame, CostumeWalkAt);');
put('\t\t\t\tint capacityAvatar = (frame.Length - (AvatarWalkAt + 4)) / 4;');
put('\t\t\t\tint capacityCostume = (frame.Length - (CostumeWalkAt + 4)) / 4;');
put('\t\t\t\tConsole.WriteLine("8E-WALK " + label + " variant=input declared_avatar=" + declaredAvatar + " capacity_avatar=" + capacityAvatar');
put('\t\t\t\t\t+ " declared_costume=" + declaredCostume + " capacity_costume=" + capacityCostume');
put('\t\t\t\t\t+ " fits_avatar=" + ((declaredAvatar >= 0 && declaredAvatar <= capacityAvatar) ? "yes" : "no")');
put('\t\t\t\t\t+ " fits_costume=" + ((declaredCostume >= 0 && declaredCostume <= capacityCostume) ? "yes" : "no"));');
put('');
put('\t\t\t\tDictionary<cpk_type, cpk_type> realOrig = new Dictionary<cpk_type, cpk_type>();');
put('\t\t\t\tDictionary<cpk_type, cpk_type> cosOrig = new Dictionary<cpk_type, cpk_type>();');
put('\t\t\t\tDictionary<cpk_type, cpk_type> realCur = new Dictionary<cpk_type, cpk_type>();');
put('\t\t\t\tDictionary<cpk_type, cpk_type> cosCur = new Dictionary<cpk_type, cpk_type>();');
put('');
put('\t\t\t\tint avatarAtOrig = 0, afterAvatarOrig = 0, costumeAtOrig = 0;');
put('\t\t\t\tstring refusalOrig = "-";');
put('\t\t\t\tbool modeOrig = false;');
put('\t\t\t\t{');
put('\t\t\t\t\tLog.Reset();');
put('\t\t\t\t\tAvatarInfo real, costume;');
put('\t\t\t\t\tbool mode;');
put('\t\t\t\t\tPacketReader reader = Replay(frame, out real, out costume, out mode);');
put('\t\t\t\t\tmodeOrig = mode;');
put('\t\t\t\t\tavatarAtOrig = reader.Offset;');
put('\t\t\t\t\tif (avatarAtOrig == AvatarWalkAt) { offsetOk++; } else { offsetBad++; }');
put('\t\t\t\t\tExtracted.Original(reader, real, realOrig);');
put('\t\t\t\t\tafterAvatarOrig = reader.Offset;');
put('\t\t\t\t\tif (afterAvatarOrig != CostumeWalkAt) { misalignedCostumeWalkOrig++; }');
put('\t\t\t\t\tcostumeAtOrig = reader.Offset;');
put('\t\t\t\t\tExtracted.Original(reader, costume, cosOrig);');
put('\t\t\t\t\trefusalOrig = Log.FirstRefusal;');
put('\t\t\t\t\tif (refusalOrig != "-") { refusalFramesOrig++; }');
put('\t\t\t\t\tpairsOrig += realOrig.Count + cosOrig.Count;');
put('\t\t\t\t\tConsole.WriteLine("8E-WALK " + label + " variant=original avatar_walk_starts=" + avatarAtOrig + " costume_walk_starts=" + costumeAtOrig');
put('\t\t\t\t\t\t+ " mode=" + (mode ? 1 : 0) + " pairs_real=" + realOrig.Count + " pairs_cos=" + cosOrig.Count');
put('\t\t\t\t\t\t+ " real=" + Map(realOrig) + " cos=" + Map(cosOrig) + " refusal=" + refusalOrig);');
put('\t\t\t\t}');
put('');
put('\t\t\t\tint avatarAtCur = 0, costumeAtCur = 0;');
put('\t\t\t\tstring refusalCur = "-";');
put('\t\t\t\t{');
put('\t\t\t\t\tLog.Reset();');
put('\t\t\t\t\tAvatarInfo real, costume;');
put('\t\t\t\t\tbool mode;');
put('\t\t\t\t\tPacketReader reader = Replay(frame, out real, out costume, out mode);');
put('\t\t\t\t\tavatarAtCur = reader.Offset;');
put('\t\t\t\t\tExtracted.Guarded(reader, real, realCur);');
put('\t\t\t\t\tcostumeAtCur = reader.Offset;');
put('\t\t\t\t\tExtracted.Guarded(reader, costume, cosCur);');
put('\t\t\t\t\trefusalCur = Log.FirstRefusal;');
put('\t\t\t\t\tif (refusalCur != "-") { refusalFramesCur++; }');
put('\t\t\t\t\tpairsCur += realCur.Count + cosCur.Count;');
put('\t\t\t\t\tConsole.WriteLine("8E-WALK " + label + " variant=guarded avatar_walk_starts=" + avatarAtCur + " costume_walk_starts=" + costumeAtCur');
put('\t\t\t\t\t\t+ " mode=" + (mode ? 1 : 0) + " pairs_real=" + realCur.Count + " pairs_cos=" + cosCur.Count');
put('\t\t\t\t\t\t+ " real=" + Map(realCur) + " cos=" + Map(cosCur) + " refusal=" + refusalCur);');
put('\t\t\t\t}');
put('');
put('\t\t\t\tbool same = Map(realOrig) == Map(realCur) && Map(cosOrig) == Map(cosCur);');
put('\t\t\t\tif (!same)');
put('\t\t\t\t{');
put('\t\t\t\t\tframesDiffer++;');
put('\t\t\t\t\tif (realCur.Count + cosCur.Count == 0 && realOrig.Count + cosOrig.Count > 0) { framesOrigOnly++; }');
put('\t\t\t\t}');
put('\t\t\t\tConsole.WriteLine("8E-WALK " + label + " variant=verdict same_map=" + (same ? "yes" : "no")');
put('\t\t\t\t\t+ " pairs_original=" + (realOrig.Count + cosOrig.Count) + " pairs_guarded=" + (realCur.Count + cosCur.Count)');
put('\t\t\t\t\t+ " mode_agrees=" + (modeOrig ? "1" : "0")');
put('\t\t\t\t\t+ " original_moves_costume_walk_off_its_field=" + (afterAvatarOrig != CostumeWalkAt ? "yes" : "no"));');
put('\t\t\t}');
put('\t\t\tConsole.WriteLine("8E-WALK SUMMARY avatar_walk_start_matches_handler_prologue ok=" + offsetOk + " bad=" + offsetBad);');
put('\t\t\tConsole.WriteLine("8E-WALK SUMMARY original refusal_frames=" + refusalFramesOrig + " total_pairs=" + pairsOrig');
put('\t\t\t\t+ " frames_whose_costume_walk_starts_in_the_wrong_place=" + misalignedCostumeWalkOrig);');
put('\t\t\tConsole.WriteLine("8E-WALK SUMMARY guarded refusal_frames=" + refusalFramesCur + " total_pairs=" + pairsCur);');
put('\t\t\tConsole.WriteLine("8E-WALK SUMMARY frames_where_the_two_disagree=" + framesDiffer + " of " + Raw.Length + " original_only_pairs=" + framesOrigOnly);');
put('\t\t\treturn 0;');
put('\t\t}');
put('\t}');
put('}');

fs.writeFileSync(path.join(outDir, 'HarnessWalkAb.cs'), L.join('\n') + '\n', 'utf8');

const tsv = [];
tsv.push('frame\tfile\ttimestamp_utc\tconnection_id\tpkt_len\tuse_costume_mode\tdeclared_avatar_at_' + AVATAR_WALK
  + '\tcapacity_avatar\tdeclared_costume_at_' + COSTUME_WALK + '\tcapacity_costume\treal_wear\tcos_wear');
for (const f of frames) {
  tsv.push([f.id, f.file, f.time, f.conn, f.len, f.mode, f.declaredAvatar, f.capacityAvatar, f.declaredCostume, f.capacityCostume, f.real.join(','), f.cos.join(',')].join('\t'));
}
fs.writeFileSync(path.join(outDir, 'frames.tsv'), tsv.join('\n') + '\n', 'utf8');

console.log('wrote ' + path.join(outDir, 'HarnessWalkAb.cs'));
console.log('wrote ' + path.join(outDir, 'frames.tsv'));
console.log('8E-GEN dump_files=' + dumpFiles.length + ' savecharsetting_rows=' + scanned + ' retained=' + frames.length + ' no_hex=' + noHex + ' too_short=' + tooShort);
console.log('8E-GEN dyePad baseline=' + padOld + ' current=' + padNew + ' readerStart=' + READER_START + ' halfBytes=' + HALF + ' avatarCountField=' + AVATAR_WALK + ' costumeCountField=' + COSTUME_WALK + ' minFrameBytes=' + MIN_BYTES);
console.log('8E-GEN body_original_chars=' + bodyOld.length + ' body_current_chars=' + bodyNew.length + ' bodies_identical=no');
