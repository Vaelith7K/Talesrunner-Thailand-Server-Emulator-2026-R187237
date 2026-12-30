'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error('FAIL: ' + message); checks.push(message); }
const checks = [];

const serializer = read('AgentServer/AgentServer.Packet.Send/SEASON_CHANNEL_SCHEDULE_ACK.cs');
const handler = read('AgentServer/AgentServer.Packet/CompetitionEventHandle.cs');
const writer = read('LocalCommons/LocalCommons.Network/PacketWriter.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');

const rStart = serializer.indexOf('if (useR188607WireLayout)');
const legacyStart = serializer.indexOf('else', rStart);
const loopStart = serializer.indexOf('foreach (ScheduleEntry entry in entries)');
ok(rStart >= 0 && legacyStart > rStart && loopStart >= 0,
   'serializer contains distinct R188607 and legacy row-layout branches');

const rBranch = serializer.slice(rStart, legacyStart);
const rFields = [
  'ns.WriteAnsiFixed_intSize(entry.Start);',
  'ns.WriteAnsiFixed_intSize(entry.End);',
  'ns.WriteAnsiFixed_intSize(entry.Kinds);',
  'ns.Write(entry.Id);'
];
let last = -1;
for (const field of rFields) {
  const at = rBranch.indexOf(field);
  ok(at > last, 'R188607 field order: ' + field);
  last = at;
}

const legacy = serializer.slice(legacyStart, serializer.indexOf('\n\t\t\t}', legacyStart));
const legacyFields = [
  'ns.Write(entry.Id);',
  'ns.WriteAnsiFixed_intSize(entry.Start);',
  'ns.WriteAnsiFixed_intSize(entry.End);',
  'ns.WriteAnsiFixed_intSize(entry.Kinds);'
];
last = -1;
for (const field of legacyFields) {
  const at = legacy.indexOf(field);
  ok(at > last, 'legacy field order preserved: ' + field);
  last = at;
}

ok(serializer.includes('public SEASON_CHANNEL_SCHEDULE_ACK(byte last)\n\t\t\t: this(last, false)'),
   'one-argument constructor retains the legacy wire layout');
ok(writer.includes('short num = (short)TRAnsi.Encoding.GetBytes(value).Length;') &&
   writer.includes('Write(num);'),
   'WriteAnsiFixed_intSize uses a UInt16-sized TRAnsi byte-length prefix');
ok(writer.includes('TRAnsi.Encoding.GetBytes(value, 0, length, m_Stream.GetBuffer(), (int)m_Stream.Position);') &&
   writer.includes('m_Stream.Position += num;'),
   'WriteAnsiFixed_intSize writes the encoded TRAnsi payload and advances by its byte length');

const helperStart = handler.indexOf('private static void SendSeasonChannelSchedule');
const helperEnd = handler.indexOf('public static void Handle_SEASON_CHANNEL_SCHEDULE_REQ', helperStart);
const helper = handler.slice(helperStart, helperEnd);
ok(helper.includes('Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase'),
   'layout selection is isolated to ClientProfileId R188607');
ok(helper.includes('new SEASON_CHANNEL_SCHEDULE_ACK(last, useR188607WireLayout)'),
   'selected profile-specific layout is passed to serializer');
ok((handler.match(/SendSeasonChannelSchedule\(Client, last\);/g) || []).length === 6,
   'all six CompetitionEvent schedule sends use the profile-aware helper');
ok(!handler.includes('Client.SendAsync(new SEASON_CHANNEL_SCHEDULE_ACK(last));'),
   'no direct unprofiled schedule ACK sends remain in CompetitionEventHandle');

ok(opcodes.includes('new Entry("eServer_SEASON_CHANNEL_SCHEDULE_REQ", 2116, 2124)') &&
   opcodes.includes('new Entry("eServer_SEASON_CHANNEL_SCHEDULE_ACK", 2117, 2125)'),
   'R188607 request 2116 / ACK 2117 profile mapping remains unchanged');

console.log('PASS: ' + checks.length + ' R188607 Season Channel Schedule wire-layout checks.');
for (const check of checks) console.log(' - ' + check);
console.log('INFO: source-level acceptance only; Release build and live Client test remain separate.');
