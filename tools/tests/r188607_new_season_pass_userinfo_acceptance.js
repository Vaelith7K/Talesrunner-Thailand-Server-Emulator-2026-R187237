// Static acceptance for the R188607 Season Pass button -> UserInfo protocol.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const handler = read('AgentServer/AgentServer.Packet/CompetitionEventHandle.cs');
const ack = read('AgentServer/AgentServer.Packet.Send/NewSeasonPass_UserInfoAck.cs');
const rawRewardGuard = read('AgentServer/AgentServer.Packet/SeasonPassR188607Handle.cs');
const type47 = read('reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md');
const report = read('reports/R188607/R188607_NewSeasonPass_Client_DataAndProtocol.md');

// R188607 raw Client request and TX response mapping.
ok(table.includes('new Entry("eServer_NEW_SEASON_PASS_USER_INFO_REQ", 1199, 1805)'),
   'raw 1199 UserInfo request maps to logical 1805');
ok(table.includes('new Entry("eServer_NEW_SEASON_PASS_USER_INFO_ACK", 1330, 1723)'),
   'logical 1723 UserInfo ACK maps to raw 1330');
ok(opcodes.includes('eServer_NEW_SEASON_PASS_USER_INFO_REQ = 1805'),
   'UserInfo request logical opcode is 1805');
ok(opcodes.includes('eServer_NEW_SEASON_PASS_USER_INFO_ACK = 1723'),
   'UserInfo ACK logical opcode is 1723');

// The Type47 SeasonPassBtn vcall reaches the V2 dialog method and its
// raw-1199 empty-body request builder. Keep this separate from GetBtn raw1000.
ok(type47.includes('SeasonPassBtn') && type47.includes('0x1401E4A40') &&
   type47.includes('0x1401E55CE') && type47.includes('0x14075A410'),
   'Type47 SeasonPassBtn path reaches the raw-1199 UserInfo request builder');
ok(report.includes('raw outer opcode 1199') || report.includes('raw 1199'),
   'Season Pass report records the UserInfo request wire ID');
ok(rawRewardGuard.includes('RawOuterOpcode = 1000'),
   'separate GetBtn reward capture remains limited to raw 1000');
ok(rawRewardGuard.includes('return rawOpcode == RawOuterOpcode'),
   'GetBtn reward guard does not claim raw-1199 UserInfo traffic');

// R188607 server dispatch: raw1199 is translated, then handled by the
// established logical UserInfo handler, rather than the raw-1000 reward guard.
const route = connection.indexOf('case Opcodes.eServer_NEW_SEASON_PASS_USER_INFO_REQ:');
const routeCall = connection.indexOf('CompetitionEventHandle.Handle_NewSeasonPassUserInfo(this, packetReader, b)', route);
const nextCase = connection.indexOf('\n\t\t\t\tcase ', route + 1);
ok(route >= 0 && routeCall > route && (nextCase < 0 || routeCall < nextCase),
   'logical UserInfo request reaches CompetitionEventHandle');
ok(handler.includes('public static void Handle_NewSeasonPassUserInfo(ClientConnection Client, PacketReader reader, byte last)'),
   'Competition Event handler exposes the UserInfo route');
const userInfoHandlerStart = handler.indexOf('public static void Handle_NewSeasonPassUserInfo');
const userInfoHandlerEnd = handler.indexOf('public static void Handle_TeamPointGathering', userInfoHandlerStart);
const userInfoHandler = handler.slice(userInfoHandlerStart, userInfoHandlerEnd);
ok(userInfoHandler.includes('LoadNewSeasonPassRows(user != null ? user.UserNum : 0)'),
   'UserInfo handler loads rows for the current account');
ok(userInfoHandler.includes('Client.SendAsync(new NewSeasonPass_UserInfoAck(rows, last))'),
   'UserInfo handler sends the existing mapped ACK');
ok(userInfoHandler.includes('R188607DiagnosticLog.Write') &&
   userInfoHandler.includes('"SEASONPASS_USERINFO_ROWS"') &&
   userInfoHandler.includes('rowCount={1} rows=[{2}]') &&
   userInfoHandler.includes('rows.Select(row => string.Format'),
   'R188607 structured diagnostics expose Kind/Group/flag/time rows before the unchanged ACK');

// Keep the UserInfo body byte order exact. Each row ends with a 32-bit
// subCount (currently zero); the Client's nested entries are 3 bytes each.
const ackStart = ack.indexOf('public sealed class NewSeasonPass_UserInfoAck');
const ackEnd = ack.indexOf('public sealed class CompetitionEvent_TeamPointAck', ackStart);
const serializer = ack.slice(ackStart, ackEnd);
ok(serializer.includes('ns.Write((ushort)Opcodes.eServer_NEW_SEASON_PASS_USER_INFO_ACK)'),
   'serializer uses the logical Season Pass UserInfo ACK opcode');
ok(serializer.includes('ns.Write(0);') && serializer.includes('ns.Write(count);'),
   'serializer writes success status then row count');
const rowWrites = [
  'ns.Write(row.Kind);',
  'ns.Write(row.Group);',
  'ns.Write(row.FreeLvl);',
  'ns.Write(row.PlusLvl);',
  'ns.Write(row.StartMs);',
  'ns.Write(row.EndMs);'
].map(token => serializer.indexOf(token));
rowWrites.push(serializer.indexOf('ns.Write(0);', rowWrites[rowWrites.length - 1] + 1));
ok(rowWrites.every(i => i >= 0), 'serializer writes all Client row fields and zero subCount');
ok(rowWrites.every((i, n) => n === 0 || rowWrites[n - 1] < i),
   'serializer row field order matches the Client parser');
ok(serializer.includes('_ = last;'), 'TCP sequence byte remains transport framing, not an application trailer');
ok(!serializer.includes('row.Point') && !serializer.includes('row.UsePeriod') &&
   !serializer.includes('row.AccEnable'),
   'serializer does not append unrelated query fields beyond the Client row contract');
ok(serializer.includes('ns.Write(0);'),
   'current Server row emits subCount=0 and therefore no 3-byte subrecords');
ok(serializer.includes('Client.SendAsync') === false,
   'ACK serializer itself does not send packets; the handler owns mapped SendAsync');

// The UserInfo ACK must use normal profile TX translation (logical1723 -> raw1330).
ok(userInfoHandler.includes('Client.SendAsync(new NewSeasonPass_UserInfoAck'),
   'UserInfo ACK uses the normal mapped SendAsync transport');
ok(!userInfoHandler.includes('SendAsyncRaw'),
   'UserInfo response does not bypass the profile TX opcode map');
ok(report.includes('raw 1000') && report.includes('raw 1199'),
   'Season Pass documentation keeps GetBtn reward and UserInfo bootstrap wire IDs distinct');

console.log('R188607 New Season Pass UserInfo acceptance: PASS');
console.log('INFO: SeasonPassBtn -> raw1199 -> logical1805 handler -> logical1723/raw1330 ACK; raw1000/raw1743 reward claim remains separate.');
