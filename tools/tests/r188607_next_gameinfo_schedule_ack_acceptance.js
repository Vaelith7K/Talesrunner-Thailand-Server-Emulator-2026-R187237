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
const utility = read('AgentServer/LocalCommons.Utilities/Utility.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');

const r188607CtorStart = packet.indexOf('public CompetitionEvent_NextGameInfo(byte last, DateTime scheduleStart, DateTime scheduleEnd)');
const legacyCtorStart = packet.indexOf('public CompetitionEvent_NextGameInfo(byte last)', r188607CtorStart);
ok(r188607CtorStart >= 0 && legacyCtorStart > r188607CtorStart,
   'R188607 success serializer overload exists while legacy constructor remains');

const success = packet.slice(r188607CtorStart, legacyCtorStart);
const expectedFields = [
  'ns.Write(0);',
  'ns.Write((short)0);',
  'ns.Write((byte)0);',
  'ns.Write((byte)0);',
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
  const at = success.indexOf(field, cursor + 1);
  ok(at > cursor, 'R188607 success body order: ' + field);
  cursor = at;
}
ok(success.includes('ns.WriteOP(Opcodes.eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK);'),
   'R188607 success body uses NEXT_GAMEINFO_ACK logical opcode');
ok(legacyCtorStart >= 0 && packet.slice(legacyCtorStart).includes('ns.Write(1);') &&
   packet.slice(legacyCtorStart).includes('Utility.ConvertToTimestamp(DateTime.Today)'),
   'legacy one-argument packet body remains untouched');
ok(utility.includes('DateTimeKind.Utc).ToLocalTime()') &&
   utility.includes('(GameDate.ToGregorian(value) - Time).TotalMilliseconds'),
   'timestamp helper uses local epoch milliseconds with Gregorian-normalized input');

const pushAt = login.indexOf('Client.SendAsync(new CompetitionEvent_NextGameInfo(last, scheduleStart, scheduleEnd));');
const guardAt = login.lastIndexOf('if (traceR188607Type47)', pushAt);
ok(pushAt >= 0 && guardAt >= 0,
   'NextGameInfo ACK is pushed only inside the R188607 profile guard');
ok(login.includes('DateTime scheduleStart = scheduleNow.Date.AddHours(4);') &&
   login.includes('scheduleStart.AddMinutes(59).AddSeconds(59).AddMilliseconds(999);'),
   'daily schedule bounds encode 04:00 through 04:59:59.999');
ok(login.includes('if (scheduleNow >= scheduleEnd)') &&
   login.includes('scheduleStart = scheduleStart.AddDays(1);') &&
   login.includes('scheduleEnd = scheduleEnd.AddDays(1);'),
   'logins after today's window are assigned the next day's window');
ok(login.indexOf('CompetitionEventHandle.SendAlreadyJoinedAtLogin(Client, last);') < pushAt,
   'NextGameInfo is sent after party/event login state');
ok(login.includes('"R188607_NEXT_GAMEINFO userNum={UserNum} start={Start:yyyy-MM-dd HH:mm:ss.fff} end={End:yyyy-MM-dd HH:mm:ss.fff} ack=raw381"'),
   'login emits a timestamped R188607 ACK diagnostic');
ok(opcodes.includes('new Entry("eServer_COMPETITION_EVENT_NEXT_GAMEINFO_ACK", 381, 546)'),
   'raw381 / logical546 mapping remains unchanged');

console.log('PASS: ' + checks.length + ' R188607 NextGameInfo ACK assertions.');
for (const check of checks) console.log(' - ' + check);
console.log('INFO: source-level assertions only; run/build/live Client checks remain separate.');
