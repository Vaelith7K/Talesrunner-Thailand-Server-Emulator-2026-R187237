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
ok((connection.match(/_connection\.Tell\(Tcp\.Write\.Create\([^\\n]*\), _self\);/g) || []).length === 4,
   'all TCP write commands use the captured ClientConnection actor reference as sender');
ok(!/_connection\.Tell\(Tcp\.Write\.Create\([^\\n]*\), Self\);/.test(connection),
   'send methods never resolve ActorBase.Self from an async call context');
ok(connection.includes('Receive<Tcp.CommandFailed>') &&
   connection.includes('R188607DiagnosticLog.Write("TCP_COMMAND_FAILED"'),
   'asynchronous TCP command failures are captured durably');
ok(connection.includes('R188607DiagnosticLog.Write("TCP_CONNECTION_CLOSED"'),
   'connection-close evidence is persisted');
ok(connection.includes('R188607DiagnosticLog.Write("TX_EXCEPTION"'),
   'synchronous packet-send exceptions are persisted');
ok(connection.includes('logicalOpcode == (ushort)Opcodes.eServer_COMPETITION_EVENT_PLAYERCOUNT_LIST_ACK'),
   'PlayerCount ACK is included in durable NetPacket TX tracing');
ok(connection.includes('opcode == (ushort)Opcodes.eServer_GET_SERVERSETTING_INFO_ACK'),
   'byte-array ServerSetting ACK remains covered');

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
