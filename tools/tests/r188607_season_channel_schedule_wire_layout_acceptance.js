'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error('FAIL: ' + message); checks.push(message); }
const checks = [];

const serializer = read('AgentServer/AgentServer.Packet.Send/SEASON_CHANNEL_SCHEDULE_ACK.cs');
const handler = read('AgentServer/AgentServer.Packet/CompetitionEventHandle.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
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

const partyInfoStart = handler.indexOf('public static void Handle_PartyUserInfo(');
const legacyBranchStart = handler.indexOf('// Preserve the legacy behavior for all non-R188607 profiles.', partyInfoStart);
const partyInfoBranch = handler.slice(partyInfoStart, legacyBranchStart);
const partyInfoAckAt = partyInfoBranch.indexOf('Client.SendAsync(new CompetitionEvent_PartyUserInfo(');
const playerCountAckAt = partyInfoBranch.indexOf('Client.SendAsync(new CompetitionEvent_RoomKindPlayerNum(');
const seasonScheduleAt = partyInfoBranch.indexOf('SendSeasonChannelSchedule(Client, last);');
ok(partyInfoStart >= 0 && legacyBranchStart > partyInfoStart &&
   partyInfoAckAt >= 0 && playerCountAckAt > partyInfoAckAt && seasonScheduleAt > playerCountAckAt,
   'R188607 PartyUserInfo ACK is queued before RoomKind PlayerCount and Season Channel Schedule');

const sendStart = connection.indexOf('public void SendAsync(NetPacket packet)');
const sendEnd = connection.indexOf('public bool SendAsyncRaw(NetPacket packet)', sendStart);
const sendMethod = connection.slice(sendStart, sendEnd);
ok(sendStart >= 0 && sendEnd > sendStart &&
   sendMethod.includes('logicalOpcode == (ushort)Opcodes.eServer_SEASON_CHANNEL_SCHEDULE_ACK') &&
   sendMethod.includes('Profile.Tx.Resolve(logicalOpcode, out mappingApplied)') &&
   sendMethod.indexOf('_connection.Tell(') < sendMethod.indexOf('R188607 SeasonChannelSchedule TX submitted'),
   'ClientConnection logs the R188607 logical ACK, resolved raw opcode and TCP write submission after queueing');



ok(opcodes.includes('new Entry("eServer_SEASON_CHANNEL_SCHEDULE_REQ", 2116, 2124)') &&
   opcodes.includes('new Entry("eServer_SEASON_CHANNEL_SCHEDULE_ACK", 2117, 2125)'),
   'R188607 request 2116 / ACK 2117 profile mapping remains unchanged');

ok(serializer.includes('private const string AtelierRoomKinds = "392,393,394,395,396,397,398,399,400,402";'),
   'Atelier allowlist uses exactly the ten RoomKinds from the Client Join_1..Join_10 resource');
ok(serializer.includes('bool addR188607AtelierKinds = useR188607WireLayout && activeEventType == 34;') &&
   serializer.includes('kinds = AppendRoomKinds(kinds, AtelierRoomKinds);'),
   'only the R188607 layout with active EventType34 extends the ServerSetting-backed RoomKind list');
const appendStart = serializer.indexOf('private static string AppendRoomKinds');
const appendEnd = serializer.indexOf('private static bool ContainsAllAtelierRoomKinds', appendStart);
const appendHelper = serializer.slice(appendStart, appendEnd);
ok(appendStart >= 0 && appendEnd > appendStart &&
   appendHelper.includes('seen.Add(value)') && appendHelper.includes('string.Join(",", values)'),
   'allowlist extension preserves existing entries and avoids duplicate RoomKind tokens');
ok(serializer.includes('string scheduleSource = entries == null ? "ServerSetting" : "Logs/Agent/season_schedule.txt";'),
   'an explicit season_schedule.txt override retains precedence and is not silently rewritten');
ok(serializer.includes('entry.Kinds, ContainsAllAtelierRoomKinds(entry.Kinds)'),
   'each actual outgoing schedule entry logs whether it contains every Atelier RoomKind');

const baseKinds = '381,382,392,310,382';
const atelierKinds = '392,393,394,395,396,397,398,399,400,402';
const mergedKinds = Array.from(new Set(baseKinds.split(',').concat(atelierKinds.split(',')))).join(',');
ok(mergedKinds.split(',').filter(x => x === '382').length === 1 &&
   atelierKinds.split(',').every(x => mergedKinds.split(',').includes(x)) &&
   mergedKinds.startsWith('381,382,392,310'),
   'allowlist behavior example keeps existing order, appends missing Atelier IDs and deduplicates');


console.log('PASS: ' + checks.length + ' R188607 Season Channel Schedule wire-layout checks.');
for (const check of checks) console.log(' - ' + check);
console.log('INFO: source-level acceptance only; Release build and live Client test remain separate.');
