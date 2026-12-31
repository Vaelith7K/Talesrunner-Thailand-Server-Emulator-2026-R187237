'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) {
  if (!value) throw new Error('FAIL: ' + message);
  checks.push(message);
}
const checks = [];

const logger = read('AgentServer/AgentServer.Network.Connection/R188607DiagnosticLog.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const login = read('AgentServer/AgentServer.Holders/LoginTrafficManager.cs');
const eventHandler = read('AgentServer/AgentServer.Packet/CompetitionEventHandle.cs');
const eventChannel = read('AgentServer/AgentServer.Packet/EventChannelRenewalR188607Handle.cs');
const program = read('AgentServer/AgentServer/Program.cs');

for (const token of [
  'MaxFileBytes = 8L * 1024L * 1024L',
  'MaxArchiveFiles = 4',
  'RotateIfRequired(path, bytes.Length)',
  'stream.Flush(true)',
  'Environment.SpecialFolder.LocalApplicationData',
  'TRServer", "AgentServer", "log", "R188607',
  'FileShare.ReadWrite | FileShare.Delete',
  'Interlocked.CompareExchange',
  'Trace.WriteLine(report)'
]) {
  ok(logger.includes(token), 'durable logger provides ' + token);
}
ok(logger.includes('diagnostics-" + now.ToString("yyyyMMdd") + ".log'),
   'diagnostics are partitioned by local calendar day');
ok(logger.includes('Replace("\\r", " ")') && logger.includes('Replace("\\n", " ")'),
   'diagnostic events are normalized to one physical line');

const writes = connection.split('_connection.Tell(Tcp.Write.Create').length - 1;
ok(writes === 4, 'all four ClientConnection TCP write paths are instrumented');
ok(connection.includes('private readonly IActorRef _self;') &&
   connection.includes('_self = Self;'),
   'ClientConnection captures its actor reference while constructor ActorContext is active');
ok(connection.split('_connection.Tell(Tcp.Write.Create(').length - 1 === 4 &&
   connection.split('), _self);').length - 1 === 4,
   'all four TCP write commands use the captured ClientConnection actor reference as sender');
ok(!connection.includes('), Self);'),
   'send methods never resolve ActorBase.Self from an async call context');
ok(connection.includes('Receive<Tcp.CommandFailed>') &&
   connection.includes('R188607DiagnosticLog.Write("TCP_COMMAND_FAILED"'),
   'asynchronous TCP command failures are captured durably');
ok(connection.includes('R188607DiagnosticLog.Write("TCP_CONNECTION_CLOSED"'),
   'connection-close evidence is persisted');
ok(connection.includes('R188607DiagnosticLog.Write("TX_EXCEPTION"'),
   'synchronous packet-send exceptions are persisted');
ok(connection.includes('R188607PacketHistoryLimit = 64') &&
   connection.includes('Queue<string> _r188607PacketHistory'),
   'per-connection packet history is bounded to the latest 64 metadata entries');
for (const route of ['RX", "Outer', 'TX_SUBMITTED", "NetPacket', 'TX_SUBMITTED", "RawNetPacket', 'TX_SUBMITTED", "RoomInner', 'TX_SUBMITTED", "ByteArray']) {
  ok(connection.includes('TrackR188607Packet("' + route),
     'packet history records ' + route.replace('"', ''));
}
ok(connection.includes('recentPackets=[{7}]') &&
   connection.includes('GetR188607PacketHistory()'),
   'peer-close diagnostics include the recent per-connection packet history');
ok(connection.includes('recentPackets=[{2}]'),
   'TCP command-failure diagnostics include the recent per-connection packet history');
ok(connection.includes('clientConnection.HandleReceived(array2, num2)') &&
   connection.includes('data.Length, frameBytes'),
   'RX history records the original TCP frame length from the frame parser');
ok(connection.includes('TrackR188607Packet("TX_SUBMITTED"'),
   'TX history is explicitly marked as a write submission, not socket-delivery proof');
const rawSendStart = connection.indexOf('public bool SendAsyncRaw(NetPacket packet)');
const rawSendEnd = connection.indexOf('private void SendAsyncRoomInner', rawSendStart);
const rawSendBody = connection.slice(rawSendStart, rawSendEnd);
ok(rawSendBody.includes('ushort opcode = (ushort)(payload[0] | (payload[1] << 8));') &&
   rawSendBody.includes('TrackR188607Packet("TX_SUBMITTED", "RawNetPacket", opcode, opcode, false,'),
   'raw NetPacket diagnostics resolve their opcode from the local payload before recording');
ok(connection.includes('private void HandleReceived(byte[] data, int frameBytes)') &&
   connection.split('HandleReceived(array2, num2)').length - 1 === 1,
   'the received TCP frame length is passed exactly once into the packet handler');
const historyStart = connection.indexOf('private void TrackR188607Packet(');
const historyEnd = connection.indexOf('private string GetR188607PacketHistory()', historyStart);
const historyBody = connection.slice(historyStart, historyEnd);
ok(historyBody.includes('payloadBytes={6}') &&
   !historyBody.includes('payloadHex') &&
   !historyBody.includes('BitConverter.ToString'),
   'packet history stores opcode/size/state metadata, not packet payload bytes');
ok(historyBody.includes('{0:HH:mm:ss.fff}') && historyBody.includes('DateTime.Now'),
   'packet history timestamps each RX/TX metadata entry for sequence correlation');
ok(connection.includes('logicalOpcode == (ushort)Opcodes.eServer_COMPETITION_EVENT_PLAYERCOUNT_LIST_ACK'),
   'PlayerCount ACK is included in durable NetPacket TX tracing');
ok(connection.includes('opcode == (ushort)Opcodes.eServer_GET_SERVERSETTING_INFO_ACK'),
   'byte-array ServerSetting ACK remains covered');
for (const opcode of [
  'eServer_COMPETITION_EVENT_PARTY_USER_INFO_ACK',
  'eServer_COMPETITION_EVENT_PARTY_INFO_ACK',
  'eServer_COMPETITION_EVENT_TODAY_GAME_ACK'
]) {
  ok(connection.includes('logicalOpcode == (ushort)Opcodes.' + opcode),
     'selected Event Channel ACK payload is traced for ' + opcode);
}
ok(connection.includes('R188607DiagnosticLog.Write("EVENT_CHANNEL_ACK_TX_SUBMITTED"') &&
   connection.includes('payloadHex={7}') && connection.includes('session, CurrentAccount.UserNum'),
   'selected Event Channel ACK payload hex is persisted with connection/session correlation');
ok(eventChannel.includes('R188607DiagnosticLog.Write("EVENT_CHANNEL_RENEWAL_CAPTURED"') &&
   eventChannel.includes('Math.Min(packetBytes, 256)') &&
   eventChannel.includes('truncated={9}') &&
   eventChannel.includes('ackSent=false'),
   'EventChannelRenewal request payload samples are durably captured with a 256-byte cap and no speculative ACK');

ok(login.includes('R188607DiagnosticLog.Write("TYPE47_SETTING_LOGIN"'),
   'per-login useCompetitionEvent visibility proof is stored outside Console');
for (const field of ['state={3}', 'source={4}', 'value={5}', 'fdOnlyServerSetting={6}', 'logicalOpcode=1200 expectedRaw=193']) {
  ok(login.includes(field), 'per-login durable TypeID47 trace preserves ' + field);
}

ok(eventHandler.includes('R188607DiagnosticLog.Write("PLAYERCOUNT_REQUEST_HANDLED"'),
   'PlayerCount request handler invocation is persisted');
ok(eventHandler.includes('atelierRoomKinds=[{3}]') &&
   eventHandler.includes('RoomHolder.RoomKindPlayerNum.Count'),
   'PlayerCount trace records the cached Atelier RoomKind values and total cache count');

ok(program.includes('R188607DiagnosticLog.Write("AGENTSERVER_START"'),
   'AgentServer startup marker confirms the instrumented build launched');

console.log('PASS: ' + checks.length + ' R188607 AgentServer durable diagnostics checks.');
for (const check of checks) console.log(' - ' + check);
console.log('INFO: source-level acceptance only; Windows Release build and TCP runtime failure injection still require execution.');
