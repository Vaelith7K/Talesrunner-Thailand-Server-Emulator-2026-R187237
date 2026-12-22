// Guards the authoritative R188607 Server-time path consumed by TR Auction ACK5 deadlines.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const lobby = read('AgentServer/AgentServer.Packet/LobbyHandle.cs');
const ping = read('AgentServer/AgentServer.Packet.Send/PingTime.cs');
const opcodeTable = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const auction = read('AgentServer/AgentServer.Packet/TRAuctionR188607Handle.cs');
const trace = read('reports/R188607/R188607_EventChannelRenewal_Bootstrap_Trace.md');
const parameters = read('reports/R188607/R188607_PointGathering_Configurable_Parameters.md');

const dispatch = connection.indexOf('case Opcodes.eServer_GET_SERVER_TIME_REQ:');
ok(dispatch >= 0 && connection.indexOf('LobbyHandle.HandlePingTime(this, 1, b)', dispatch) > dispatch,
   'GET_SERVER_TIME_REQ dispatches to the existing PingTime handler');
const handlerStart = lobby.indexOf('public static void HandlePingTime');
const handlerEnd = lobby.indexOf('public static void Handle_SinglePlay', handlerStart);
const handler = lobby.slice(handlerStart, handlerEnd);
ok(handler.includes('DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()') &&
   handler.includes('new PingTime(User.bLogin, time, last)'),
   'active Server-time handler creates a UTC Unix-millisecond timestamp and uses PingTime');
ok(ping.includes('ns.WriteOP(Opcodes.eServer_GET_SERVER_TIME_ACK)') && ping.includes('ns.Write(time)'),
   'PingTime serializes the logical GET_SERVER_TIME_ACK followed by one Int64');
ok(opcodeTable.includes('new Entry("eServer_GET_SERVER_TIME_REQ", 762, 716)') &&
   opcodeTable.includes('new Entry("eServer_GET_SERVER_TIME_ACK", 1926, 1287)'),
   'R188607 wire mappings are raw762→logical716 and logical1287→raw1926');
ok(opcodes.includes('eServer_GET_SERVER_TIME_REQ = 716') &&
   opcodes.includes('eServer_GET_SERVER_TIME_ACK = 1287'),
   'logical opcode enum matches the profile mapping');
ok(auction.includes('ackSent=false') && !auction.includes('SendAsync(') && !auction.includes('SendAsyncRaw('),
   'TR Auction remains capture-only while phase/deadline data is unverified');
ok(trace.includes('CTRNetEventHandler::onRecvServerTime') &&
   trace.includes('Unix epoch milliseconds') && trace.includes('AuctionResultWait'),
   'protocol trace records the Client time-sync callback and state labels');
ok(parameters.includes('Server-clock domain crosswalk') &&
   parameters.includes('DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()'),
   'separate configurable-parameter report records the proven time basis');

console.log('R188607 TR Auction Server-clock domain acceptance: PASS');
console.log('INFO: static source assertions only; this does not prove a live DB or Client run.');