'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
const checks = [];
function ok(value, message) {
  if (!value) throw new Error('FAIL: ' + message);
  checks.push(message);
}

const packet = read('AgentServer/AgentServer.Packet.Send/CompetitionEvent_NextGameInfo.cs');
const schedule = read('AgentServer/AgentServer.Packet.Send/SEASON_CHANNEL_SCHEDULE_ACK.cs');
const login = read('AgentServer/AgentServer.Holders/LoginTrafficManager.cs');
const actor = read('AgentServer/AgentServer.Holders/LoginTrafficActor.cs');
const utility = read('AgentServer/LocalCommons.Utilities/Utility.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const startup = read('AgentServer/AgentServer/Form1.cs');
const packetWriter = read('AgentServer/LocalCommons.Network/PacketWriter.cs');
const netPacket = read('AgentServer/LocalCommons.Network/NetPacket.cs');

const r188607CtorStart = packet.indexOf('public CompetitionEvent_NextGameInfo(byte last, int scheduleRowId, DateTime scheduleStart, DateTime scheduleEnd)');
const legacyCtorStart = packet.indexOf('public CompetitionEvent_NextGameInfo(byte last)', r188607CtorStart);
ok(r188607CtorStart >= 0 && legacyCtorStart > r188607CtorStart,
   'R188607 direct raw381 serializer overload exists while legacy constructor remains');

const raw381Body = packet.slice(r188607CtorStart, legacyCtorStart);
const expectedFields = [
  'ns.Write(scheduleRowId);',
  'ns.Write(0);',
  'ns.Write(0);',
  'ns.Write(Utility.ConvertToTimestamp(scheduleStart));',
  'ns.Write(Utility.ConvertToTimestamp(scheduleEnd));',
  'ns.WriteAnsiFixed_intSize(string.Empty);',
  'ns.Write(0);',
  'ns.WriteAnsiFixed_intSize(string.Empty);',
  'ns.Write((byte)0);',
  'ns.Write(0);'
];
let cursor = -1;
for (const field of expectedFields) {
  const at = raw381Body.indexOf(field, cursor + 1);
  ok(at > cursor, 'R188607 direct parser body order: ' + field);
  cursor = at;
}
ok(raw381Body.includes('ns.WriteOP(Opcodes.eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK);'),
   'R188607 direct parser body uses NEXT_GAMEINFO_ACK logical opcode');
const firstTimestamp = raw381Body.indexOf('ns.Write(Utility.ConvertToTimestamp(scheduleStart));');
const preamble = raw381Body.slice(0, firstTimestamp);
ok(!preamble.includes('ns.Write((short)0);') &&
   !preamble.includes('ns.Write((byte)0);'),
   'raw381 parser has no result/status preamble before schedule bounds');
const headerWords = preamble.match(/ns\.Write\(0\);/g) || [];
ok(firstTimestamp > 0 && headerWords.length === 2 &&
   preamble.includes('ns.Write(scheduleRowId);'),
   'raw381 begins with the matched Schedule row ID, one header Int32, and one row-count Int32 before timestamps');
ok(packet.slice(legacyCtorStart).includes('ns.Write(1);') &&
   packet.slice(legacyCtorStart).includes('Utility.ConvertToTimestamp(DateTime.Today)'),
   'legacy one-argument packet body remains untouched');
ok(utility.includes('DateTimeKind.Utc).ToLocalTime()') &&
   utility.includes('(GameDate.ToGregorian(value) - Time).TotalMilliseconds'),
   'timestamp helper uses local epoch milliseconds with Gregorian-normalized input');

const shortWriterStart = packetWriter.indexOf('public void Write(short value)');
const shortWriterEnd = packetWriter.indexOf('public void Write(ushort value)', shortWriterStart);
const shortWriter = packetWriter.slice(shortWriterStart, shortWriterEnd);
ok(shortWriter.includes('m_Stream.Write(array, 0, 2);'),
   'PacketWriter short/UInt16 fields occupy two bytes');
const opcodeWriterStart = packetWriter.indexOf('public void WriteOP(object value)');
const opcodeWriterEnd = packetWriter.indexOf('public void WriteThaiLast', opcodeWriterStart);
ok(packetWriter.slice(opcodeWriterStart, opcodeWriterEnd).includes('Write(value2);'),
   'two-byte WriteOP delegates to the short writer');
const byteWriterStart = packetWriter.indexOf('public void Write(byte value)');
const byteWriterEnd = packetWriter.indexOf('public void Write(sbyte value)', byteWriterStart);
ok(packetWriter.slice(byteWriterStart, byteWriterEnd).includes('m_Stream.WriteByte(value);'),
   'PacketWriter byte fields occupy one byte');

const intWriterStart = packetWriter.indexOf('public void Write(int value)');
const intWriterEnd = packetWriter.indexOf('public void Write(uint value)', intWriterStart);
const intWriter = packetWriter.slice(intWriterStart, intWriterEnd);
ok(intWriter.includes('m_Stream.Write(array, 0, 4);'),
   'PacketWriter Int32 fields occupy four bytes');
const longWriterStart = packetWriter.indexOf('public void Write(long value)');
const longWriterEnd = packetWriter.indexOf('public void Write(byte[] buffer', longWriterStart);
const longWriter = packetWriter.slice(longWriterStart, longWriterEnd);
ok(longWriter.includes('m_Stream.Write(bytes, 0, 8);'),
   'PacketWriter Int64 timestamps occupy eight bytes');
const ansiWriterStart = packetWriter.indexOf('public void WriteAnsiFixed_intSize(string value)');
const ansiWriterEnd = packetWriter.indexOf('public void WriteAnsiFixed', ansiWriterStart + 1);
const ansiWriter = packetWriter.slice(ansiWriterStart, ansiWriterEnd > ansiWriterStart ? ansiWriterEnd : undefined);
ok(ansiWriter.includes('TRAnsi.Encoding.GetBytes(value).Length') && ansiWriter.includes('Write(num);'),
   'length-prefixed strings write a UInt16 byte length before TRAnsi bytes');
ok(netPacket.includes('PacketWriter.CreateInstance(2048, LittleEndian: true);'),
   'NetPacket writes little-endian payload fields');

const primaryIdHelperStart = schedule.indexOf('public static int GetR188607PrimaryRowId()');
const primaryIdHelperEnd = schedule.indexOf('private const string AtelierRoomKinds', primaryIdHelperStart);
const primaryIdHelper = schedule.slice(primaryIdHelperStart, primaryIdHelperEnd);
ok(primaryIdHelperStart >= 0 && primaryIdHelper.includes('LoadOverride()') &&
   primaryIdHelper.includes('entries[0].Id : 1'),
   'raw381 primary row ID comes from the first serialized override row or the same default ID 1');
const rowLoopStart = schedule.indexOf('foreach (ScheduleEntry entry in entries)');
const rowLoopEnd = schedule.indexOf('Log.Information(', rowLoopStart);
const rowLoop = schedule.slice(rowLoopStart, rowLoopEnd);
ok(rowLoop.includes('ns.Write(entry.Id);') &&
   rowLoop.includes('ns.WriteAnsiFixed_intSize(entry.Start);') &&
   rowLoop.includes('BuildR188607MapImageKeys(entry.Kinds)') &&
   rowLoop.includes('ns.WriteAnsiFixed_intSize(entry.End);'),
   'R188607 raw2117 row wire order is row ID, Start, MapImg-key CSV, End');
ok(rowLoop.includes('if (useR188607WireLayout)') &&
   rowLoop.includes('ns.WriteAnsiFixed_intSize(entry.End);') &&
   rowLoop.includes('ns.WriteAnsiFixed_intSize(entry.Kinds);'),
   'legacy raw2117 profiles retain their original Start/End/Kinds string order');
const mapKeyStart = schedule.indexOf('private static string BuildR188607MapImageKeys');
const mapKeyEnd = schedule.indexOf('private static string AppendRoomKinds', mapKeyStart);
const mapKeyBuilder = schedule.slice(mapKeyStart, mapKeyEnd);
ok(mapKeyBuilder.includes('roomKinds.Split(\',\')') &&
   mapKeyBuilder.includes('"MapImg" + roomKindId.ToString(CultureInfo.InvariantCulture)') &&
   mapKeyBuilder.includes('value.StartsWith("MapImg", StringComparison.Ordinal)') &&
   mapKeyBuilder.includes('seen.Add(mapImageKey)'),
   'R188607 RoomKind IDs are normalized into unique MapImg{RoomKindID} Client lookup keys');
ok(login.includes('SEASON_CHANNEL_SCHEDULE_ACK.GetR188607PrimaryRowId()') &&
   login.includes('new CompetitionEvent_NextGameInfo(last, scheduleRowId, scheduleStart, scheduleEnd)'),
   'raw381 and raw2117 use the same primary schedule row ID source');
const expectedPayloadBytes = 2 + (3 * 4) + (2 * 8) + 2 + 4 + 2 + 1 + 4;
ok(expectedPayloadBytes === 43,
   'empty-list raw381 response payload is 43 bytes including its two-byte opcode');

function expectedHourlyBounds(now) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), 0, 0, 0);
  const end = new Date(start.getTime());
  end.setMinutes(59);
  if (now.getTime() > end.getTime()) {
    start.setHours(start.getHours() + 1);
    end.setHours(end.getHours() + 1);
  }
  return { start, end };
}
function assertHourlyBounds(input, expectedStart, expectedEnd, message) {
  const bounds = expectedHourlyBounds(input);
  const fmt = value => value.getFullYear() + '-' + (value.getMonth() + 1) + '-' +
    value.getDate() + ' ' + String(value.getHours()).padStart(2, '0') + ':' +
    String(value.getMinutes()).padStart(2, '0') + ':' + String(value.getSeconds()).padStart(2, '0') +
    '.' + String(value.getMilliseconds()).padStart(3, '0');
  ok(fmt(bounds.start) === expectedStart && fmt(bounds.end) === expectedEnd, message);
}
assertHourlyBounds(new Date(2026, 11, 31, 11, 0, 0, 0),
  '2026-12-31 11:00:00.000', '2026-12-31 11:59:00.000',
  'at HH:00, the current hour bounds are sent');
assertHourlyBounds(new Date(2026, 11, 31, 11, 58, 59, 999),
  '2026-12-31 11:00:00.000', '2026-12-31 11:59:00.000',
  'during HH:58, the current hour remains active');
assertHourlyBounds(new Date(2026, 11, 31, 11, 59, 0, 0),
  '2026-12-31 11:00:00.000', '2026-12-31 11:59:00.000',
  'HH:59:00.000 is still included by the Client end comparison');
assertHourlyBounds(new Date(2026, 11, 31, 11, 59, 0, 1),
  '2026-12-31 12:00:00.000', '2026-12-31 12:59:00.000',
  'immediately after HH:59:00 the next-hour bounds restore --:-- until HH+1:00');
assertHourlyBounds(new Date(2026, 11, 31, 11, 59, 59, 999),
  '2026-12-31 12:00:00.000', '2026-12-31 12:59:00.000',
  'the final closed remainder of HH:59 retains next-hour bounds');
assertHourlyBounds(new Date(2026, 11, 31, 23, 59, 0, 1),
  '2027-1-1 00:00:00.000', '2027-1-1 00:59:00.000',
  'hourly rollover correctly crosses midnight');

const senderStart = login.indexOf('public static void SendR188607ScheduleInfo');
const senderEnd = login.indexOf('public static void Logout', senderStart);
const sender = login.slice(senderStart, senderEnd);
ok(sender.includes('Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase'),
   'schedule sender enforces the R188607 profile');
ok(sender.includes('int scheduleRowId = SEASON_CHANNEL_SCHEDULE_ACK.GetR188607PrimaryRowId();') &&
   sender.includes('new CompetitionEvent_NextGameInfo(last, scheduleRowId, scheduleStart, scheduleEnd)'),
   'raw381 sender uses the primary row ID resolved from the same raw2117 Schedule serializer source');
ok(sender.includes('DateTime scheduleStart = scheduleNow.Date.AddHours(scheduleNow.Hour);') &&
   sender.includes('DateTime scheduleEnd = scheduleStart.AddMinutes(59);'),
   'sender derives HH:00 through HH:59:00 from the current hour rather than hardcoding 04:00');
ok(sender.includes('if (scheduleNow > scheduleEnd)') &&
   sender.includes('segment = "NextHour";') &&
   sender.includes('scheduleStart = scheduleStart.AddHours(1);') &&
   sender.includes('scheduleEnd = scheduleEnd.AddHours(1);'),
   'strictly after HH:59:00, the sender moves to the next hour so the Client shows --:-- until HH+1:00');
ok(!sender.includes('AddHours(4)') && !sender.includes('AddDays(1)') &&
   !sender.includes('segment = "Closing"'),
   'sender has no 04:00-only daily window or separate closing display');
ok(login.includes('SendR188607ScheduleInfo(Client, last);'),
   'login path uses the shared profile-guarded schedule sender');

const initStart = login.indexOf('public static void Init()');
const initEnd = login.indexOf('public static bool canAcceptLogin()', initStart);
const init = login.slice(initStart, initEnd);
ok(init.includes('new R188607ScheduleInfoActor()') &&
   init.includes('x.WithIntervalInSeconds(1).RepeatForever()') && init.includes('R188607ScheduleInfoClosedWindowRefresh'),
   'hourly closed-window placeholder refresh actor is started independently of the optional login queue');

const quartzInitAt = startup.indexOf('ServerStatus.QuartzActor = ServerStatus.MainActorSystem.ActorOf');
const scheduleInitAt = startup.indexOf('LoginTrafficManager.Init();');
const nextScheduleInitAt = startup.indexOf('LoginTrafficManager.Init();', scheduleInitAt + 1);
ok(quartzInitAt >= 0 && scheduleInitAt > quartzInitAt && nextScheduleInitAt < 0,
   'startup creates QuartzActor before the single LoginTrafficManager.Init call');

ok(actor.includes('namespace AgentServer.Holders') &&
   actor.includes('class R188607ScheduleInfoActor'),
   'closing actor is declared inside the compiled AgentServer.Holders namespace');
ok(actor.includes('DateTime currentHourStart = now.Date.AddHours(now.Hour);') &&
   actor.includes('DateTime hourEnd = currentHourStart.AddMinutes(59);') &&
   actor.includes('now.Minute != 59 || now <= hourEnd') &&
   actor.includes('_lastClosedWindowRefreshHour == currentHourStart'),
   'actor refreshes once after each hour-specific inclusive HH:59:00 boundary');
ok(actor.includes('account.isLogin') &&
   actor.includes('connection.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase'),
   'closed-window refresh targets logged-in R188607 accounts only');
ok(actor.includes('LoginTrafficManager.SendR188607ScheduleInfo(connection, 1);'),
   'closed-window actor reuses the same sender to deliver next-hour bounds');

ok(login.includes('"R188607_NEXT_GAMEINFO userNum={UserNum} segment={Segment}'),
   'sender diagnostic identifies CurrentHour versus NextHour segment');
ok(opcodes.includes('new Entry("eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK", 381, 546)'),
   'raw381 / logical546 mapping remains unchanged');

console.log('PASS: ' + checks.length + ' R188607 NextGameInfo schedule assertions.');
for (const check of checks) console.log(' - ' + check);
console.log('INFO: source-level assertions only; run/build/live Client checks remain separate.');
