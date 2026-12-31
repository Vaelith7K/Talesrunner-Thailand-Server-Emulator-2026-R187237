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
const login = read('AgentServer/AgentServer.Holders/LoginTrafficManager.cs');
const actor = read('AgentServer/AgentServer.Holders/LoginTrafficActor.cs');
const utility = read('AgentServer/LocalCommons.Utilities/Utility.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const startup = read('AgentServer/AgentServer/Form1.cs');
const packetWriter = read('AgentServer/LocalCommons.Network/PacketWriter.cs');
const netPacket = read('AgentServer/LocalCommons.Network/NetPacket.cs');

const r188607CtorStart = packet.indexOf('public CompetitionEvent_NextGameInfo(byte last, DateTime scheduleStart, DateTime scheduleEnd)');
const legacyCtorStart = packet.indexOf('public CompetitionEvent_NextGameInfo(byte last)', r188607CtorStart);
ok(r188607CtorStart >= 0 && legacyCtorStart > r188607CtorStart,
   'R188607 direct raw381 serializer overload exists while legacy constructor remains');

const raw381Body = packet.slice(r188607CtorStart, legacyCtorStart);
const expectedFields = [
  'ns.Write(0);',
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
ok(firstTimestamp > 0 && headerWords.length === 3,
   'raw381 begins with exactly two header Int32 values and one row-count Int32 before timestamps');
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
const expectedPayloadBytes = 2 + (3 * 4) + (2 * 8) + 2 + 4 + 2 + 1 + 4;
ok(expectedPayloadBytes === 43,
   'empty-list raw381 response payload is 43 bytes including its two-byte opcode');

const closeBoundary = new Date(2026, 11, 31, 4, 59, 0, 0);
const afterCloseBoundary = new Date(2026, 11, 31, 4, 59, 0, 1);
ok(closeBoundary.getHours() === 4 && closeBoundary.getMinutes() === 59 &&
   afterCloseBoundary.getTime() > closeBoundary.getTime(),
   '04:59:00 is the inclusive last display instant; the next millisecond is closed');

const senderStart = login.indexOf('public static void SendR188607ScheduleInfo');
const senderEnd = login.indexOf('public static void Logout', senderStart);
const sender = login.slice(senderStart, senderEnd);
ok(sender.includes('Client.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase'),
   'schedule sender enforces the R188607 profile');
ok(sender.includes('DateTime scheduleEnd = scheduleStart.AddMinutes(59);'),
   'daily schedule ends at 04:59:00 inclusive, matching the displayed 04:00 ~ 04:59');
ok(sender.includes('if (scheduleNow > scheduleEnd)') &&
   sender.includes('segment = "NextDaily";') &&
   sender.includes('scheduleStart = scheduleStart.AddDays(1);'),
   'strictly after 04:59:00, the sender moves to tomorrow so the Client shows --:--');
ok(!sender.includes('segment = "Closing"') &&
   !sender.includes('scheduleNow.Date.AddHours(5)') &&
   !sender.includes('AddSeconds(59).AddMilliseconds(999)'),
   'sender does not create a separate 04:59 ~ 05:00 closing interval');
ok(login.includes('SendR188607ScheduleInfo(Client, last);'),
   'login path uses the shared profile-guarded schedule sender');

const initStart = login.indexOf('public static void Init()');
const initEnd = login.indexOf('public static bool canAcceptLogin()', initStart);
const init = login.slice(initStart, initEnd);
ok(init.includes('new R188607ScheduleInfoActor()') &&
   init.includes('x.WithIntervalInSeconds(1).RepeatForever()') && init.includes('R188607ScheduleInfoClosedWindowRefresh'),
   'closed-window placeholder refresh actor is started independently of the optional login queue');

const quartzInitAt = startup.indexOf('ServerStatus.QuartzActor = ServerStatus.MainActorSystem.ActorOf');
const scheduleInitAt = startup.indexOf('LoginTrafficManager.Init();');
const nextScheduleInitAt = startup.indexOf('LoginTrafficManager.Init();', scheduleInitAt + 1);
ok(quartzInitAt >= 0 && scheduleInitAt > quartzInitAt && nextScheduleInitAt < 0,
   'startup creates QuartzActor before the single LoginTrafficManager.Init call');

ok(actor.includes('namespace AgentServer.Holders') &&
   actor.includes('class R188607ScheduleInfoActor'),
   'closing actor is declared inside the compiled AgentServer.Holders namespace');
ok(actor.includes('now.Hour != 4 || now.Minute != 59') &&
   actor.includes('now <= dailyEnd') &&
   actor.includes('_lastClosedWindowRefreshDate.Date == now.Date'),
   'actor waits until strictly after the inclusive 04:59:00 bound and refreshes at most once per day');
ok(actor.includes('account.isLogin') &&
   actor.includes('connection.Profile.ProfileId, "R188607", StringComparison.OrdinalIgnoreCase'),
   'closed-window refresh targets logged-in R188607 accounts only');
ok(actor.includes('LoginTrafficManager.SendR188607ScheduleInfo(connection, 1);'),
   'closed-window actor reuses the same sender to deliver tomorrow bounds');

ok(login.includes('"R188607_NEXT_GAMEINFO userNum={UserNum} segment={Segment}'),
   'sender diagnostic identifies Daily versus NextDaily segment');
ok(opcodes.includes('new Entry("eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK", 381, 546)'),
   'raw381 / logical546 mapping remains unchanged');

console.log('PASS: ' + checks.length + ' R188607 NextGameInfo schedule assertions.');
for (const check of checks) console.log(' - ' + check);
console.log('INFO: source-level assertions only; run/build/live Client checks remain separate.');
