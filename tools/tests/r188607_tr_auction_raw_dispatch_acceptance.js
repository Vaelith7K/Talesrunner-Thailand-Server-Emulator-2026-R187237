// Static acceptance for the R188607 Type47/TR Auction protocol split.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const handler = read('AgentServer/AgentServer.Packet/TRAuctionR188607Handle.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const project = read('AgentServer/AgentServer.csproj');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const lobby = read('AgentServer/AgentServer.Packet/LobbyHandle.cs');
const ack = read('AgentServer/AgentServer.Packet.Send/PackedEmptyAck.cs');

ok(handler.includes('return rawOpcode == 2170'), 'TR Auction adapter is restricted to raw 2170');
ok(handler.includes('Profile.ProfileId, "R188607"'), 'adapter is guarded by R188607 profile');
ok(handler.includes('ackSent=false'), 'adapter explicitly withholds unverified ACKs');

for (const [req, res] of [[4,5],[6,7],[8,9],[10,11],[12,13],[14,15]]) {
  ok(handler.includes('case '+req+': return '+res+';'), 'nested request/ACK pair '+req+' -> '+res);
}
ok(handler.includes('private static string ExpectedAckPayloadShape(int requestCommand)'),
   'capture adapter exposes the Client-parser-derived ACK body contract');
ok(handler.includes('status:int32; optional:int64 when status=1|6; state:int32; time:int64'),
   'GetAuctionInfo ACK shape includes conditional Int64 plus state/time fields');
ok(handler.includes('rows[count]{type:int32; take:uint8; bid:int32; item:int32; bidCost:int32; minCost:int32; maxCost:int32}'),
   'AttendanceResult ACK shape includes the 25-byte Client row layout');
ok(handler.includes('expectedAckPayloadShape={ExpectedAckPayloadShape}'),
   'capture log records the expected Client ACK layout');

ok(handler.includes('ReadInt32LE(decryptedPacket, 6)'),
   'Join request argument 0 is decoded from the first Int32 position');
ok(handler.includes('ReadInt32LE(decryptedPacket, 10)'),
   'Join request BiddingPrice is decoded from the second Int32 position');
ok(handler.includes('biddingPrice={BiddingPrice}'),
   'raw capture records the second request argument as BiddingPrice');

ok(handler.includes('requestCommand == 12 ? 8 : 0'), 'Join request has two Int32 arguments; others have none');
ok(handler.includes('int bodyBytes = Math.Max(0, packetBytes - 3);'),
   'TR Auction body length excludes both the 2-byte opcode and trailing sequence byte');
ok(handler.includes('int bytesAfterCommand = Math.Max(0, bodyBytes - 4);'),
   'nested argument-size validation excludes the command and TCP sequence byte');
ok(!handler.includes('SendAsync(') && !handler.includes('SendAsyncRaw('),
   'adapter must not fabricate a TR Auction ACK');

const route = connection.indexOf('isR188607Profile && wire == 2170');
const logicalSwitch = connection.indexOf('switch ((Opcodes)num)');
ok(route >= 0 && logicalSwitch >= 0 && route < logicalSwitch,
   'raw 2170 interception occurs before logical Thank Offering dispatch');
ok(connection.includes('TRAuctionR188607Handle.HandleProtocol(this, packetReader.Buffer)'),
   'ClientConnection invokes the profile-specific capture adapter');
ok(project.includes('AgentServer.Packet\\TRAuctionR188607Handle.cs'),
   'TR Auction adapter is included in AgentServer.csproj');

ok(table.includes('new Entry("eServer_THANK_OFFERING_PROTOCOL", 2162, 2170)'),
   'legacy Thank Offering remains mapped from raw 2162');
ok(table.includes('new Entry("eServer_ItemCollection_PROTOCOL", 2169, 2177)'),
   'raw 2169 continues to map to ItemCollection logical 2177');
ok(!/new Entry\("[^"]+",\s*2170,/.test(table),
   'raw 2170 is not added to the shared opcode map');

ok(lobby.includes('case Opcodes.eServer_ItemCollection_PROTOCOL:') ||
   lobby.includes('Handle_ItemCollectionProtocol(Client'), 'ItemCollection request handler remains present');
ok(lobby.includes('inner == 4') && lobby.includes('theme <= 0 || inner == 3'),
   'existing ItemCollection branch keeps reward and aggregate paths distinct');
ok(lobby.includes('new PackedItemCollectionValueAck(bookValue, last)'),
   'nonzero theme request returns the established theme-value ACK');
ok(ack.includes('class PackedItemCollectionValueAck') && ack.includes('ns.Write(5);'),
   'theme-value ACK serializes inner command 5');

console.log('R188607 Type47 Collection + TR Auction dispatch acceptance: PASS');
console.log('INFO: raw 2169 remains ItemCollection; raw 2170 is captured as TR Auction; no guessed Auction ACK is sent.');
