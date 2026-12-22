// Static acceptance checks for the native-confirmed R188607 Stock Exchange wire adapter.
'use strict';
const fs = require('fs');
function read(path) { return fs.readFileSync(path, 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const handler = read('AgentServer/AgentServer.Packet/StockExchangeR188607Handle.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const project = read('AgentServer/AgentServer.csproj');
const opcodeTable = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');

ok(handler.includes('OuterWireOpcode = 2168'), 'R188607 Stock Exchange raw outer opcode');
ok(handler.includes('Profile.ProfileId, "R188607"'), 'handler is guarded by the immutable R188607 profile');
ok(handler.includes('ReadUInt16LE(packet, 0) != OuterWireOpcode'), 'handler validates the raw outer opcode');
ok(handler.includes('bodyBytes != packet.Length - 3'), 'handler validates frame body accounting');
ok(handler.includes('SearchFixedBodyBytes = 14'), 'Search fixed body header is 14 bytes');
ok(handler.includes('MaximumSearchBytes = 0xFF36'), 'Search length follows the native 16-bit writer bound');

const requests = [
  [3, 'HandleSearch'],
  [4, 'ListInfo'],
  [6, 'DetailInfo'],
  [8, 'UserBuyItem'],
  [10, 'UserSellItem'],
  [12, 'UserSellCount'],
  [14, 'UserSellList'],
  [16, 'UserFinishList'],
  [18, 'UserSellCancel'],
  [20, 'UserPointReceive']
];
for (const [command, operation] of requests) {
  ok(handler.includes('case '+command+':'), 'request selector '+command);
  ok(handler.includes('"'+operation+'"') || operation === 'HandleSearch',
     'request operation '+operation);
}

for (const [command, bytes] of [[4,12],[6,8],[8,12],[10,16],[12,4],[14,4],[16,4],[18,8],[20,12]]) {
  ok(handler.includes('case '+command+':') && handler.includes(', '+bytes+','),
     'fixed request body size '+command+' => '+bytes);
}

ok(handler.includes('ReadUInt16LE(packet, 14)'), 'Search uses a 16-bit string length');
ok(handler.includes('bodyBytes != SearchFixedBodyBytes + searchBytes'), 'Search body length must match its prefix');
ok(handler.includes('connectionId={ConnectionId} session={Session}') &&
   handler.includes('GetConnectionId(client), GetSession(client)'),
   'all Stock Exchange capture/reject logs carry connection/session identity');
ok(handler.includes('reason=no_stock_exchange_service'), 'unimplemented business operations are explicitly withheld');

ok(handler.includes('fields = " listRowKey=" + ReadUInt32LE(packet, 6) + " fdItemNum=" + ReadUInt32LE(packet, 10)'), 'UserBuyItem logs selected LIST row key and itemNum lookup key');
ok(handler.includes('fields = " uniqueNumLow32=" + ReadUInt32LE(packet, 6)'), 'UserSellItem logs the inventory-entry key candidate');
ok(handler.includes('" fdItemNum=" + ReadUInt32LE(packet, 10)'), 'UserSellItem logs selected itemNum');
ok(handler.includes('" sellingPrice=" + ReadUInt32LE(packet, 14)'), 'UserSellItem logs the parsed SellingPrice');
ok(handler.includes('fields = " piece=" + ReadUInt32LE(packet, 6)'), 'UserSellCancel logs the native-confirmed piece field');
ok(handler.includes('fields = " piece=" + ReadUInt32LE(packet, 6) + " index=" + ReadUInt32LE(packet, 10)'), 'UserPointReceive logs native-confirmed piece/index fields');

ok(!handler.includes('ExchangeHandle') && !handler.includes('usp_exchangeSystem_'),
   'new Stock Exchange adapter does not call legacy Exchange handlers/procedures');
ok(!handler.includes('SendAsync(') && !handler.includes('SendAsyncRaw('),
   'adapter does not fabricate success/error ACKs without server semantics');

const route = connection.indexOf('isR188607Profile && wire == 2168');
const legacySwitch = connection.indexOf('switch ((Opcodes)num)');
ok(route >= 0 && legacySwitch >= 0 && route < legacySwitch,
   'raw 2168 is intercepted before the logical opcode switch');
ok(connection.includes('StockExchangeR188607Handle.HandleProtocol(this, packetReader.Buffer)'),
   'ClientConnection dispatches raw 2168 to the R188607 adapter');
ok(connection.includes('wire == 2168);'), 'raw 2168 is marked as a profile-specific special opcode for diagnostics');
ok(project.includes('AgentServer.Packet\\StockExchangeR188607Handle.cs'),
   'StockExchangeR188607Handle is compiled by AgentServer.csproj');

// 2168 is deliberately intercepted as a raw profile-specific protocol, not added to a
// shared/legacy logical opcode table.
ok(!/new Entry\("[^"]+",\s*2168\s*,/.test(opcodeTable),
   'raw 2168 is not added to the shared R188607 RX mapping table');

console.log('R188607 Stock Exchange wire adapter acceptance: PASS');
