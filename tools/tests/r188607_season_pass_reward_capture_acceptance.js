// Static acceptance for the R188607 New Season Pass raw-1000 reward capture gate.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const handler = read('AgentServer/AgentServer.Packet/SeasonPassR188607Handle.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const project = read('AgentServer/AgentServer.csproj');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const opcode = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const userInfoAck = read('AgentServer/AgentServer.Packet.Send/NewSeasonPass_UserInfoAck.cs');
const shopHandle = read('AgentServer/AgentServer.Packet/ShopHandle.cs');
const unknownHandle = read('AgentServer/AgentServer.Packet/UnknownHandle.cs');
const unknownWishAck = read('AgentServer/AgentServer.Packet.Send/UnknownPacket3.cs');

ok(handler.includes('RawOuterOpcode = 1000'), 'adapter is limited to raw Season Pass GetBtn opcode 1000');
ok(handler.includes('ExpectedBodyBytes = 7'), 'Client GetBtn body is exactly seven bytes after the outer opcode');
ok(handler.includes('Profile.ProfileId, "R188607"'), 'adapter is profile guarded');
ok(handler.includes('ReadInt32LE(packet, 2)'), 'first request argument is read at body offset 0');
ok(handler.includes('passKind = bodyBytes >= 4 ? ReadInt32LE(packet, 2) : int.MinValue'), 'request Int32 is identified as the Client PassKind property');
ok(handler.includes('protocolByte = bodyBytes >= 5 ? packet[6] : -1'), 'fixed protocol byte is read after PassKind');
ok(handler.includes('groupIndex = bodyBytes >= 6 ? packet[7] : -1'), 'GroupIndex property byte is read after the protocol byte');
ok(handler.includes('trailingValue = bodyBytes >= 7 ? packet[8] : -1'), 'trailing constant byte is read at the final body offset');
ok(handler.includes('protocolByte == 3 && trailingValue == 0'), 'the fixed Client protocol bytes are checked separately from PassKind and GroupIndex');
ok(handler.includes('packet.Length - 3'), 'frame accounting excludes the 2-byte opcode and trailing sequence byte');
ok(handler.includes('expectedResponseRaw=1743'), 'capture records the Client response outer opcode');
ok(handler.includes('connectionId={ConnectionId} session={Session}') &&
   handler.includes('client.ConnectionId, client.session'),
   'Season Pass GetBtn capture carries connection/session correlation');
ok(handler.includes('ackSent=false'), 'adapter is capture-only');
ok(!handler.includes('SendAsync(') && !handler.includes('SendAsyncRaw('), 'adapter sends no speculative response');
ok(!/MySqlConnection|MySqlCommand|ExecuteNonQuery|ExecuteScalar/.test(handler), 'adapter performs no database access or mutation');

const route = connection.indexOf('SeasonPassR188607Handle.Handles(wire)');
const logicalSwitch = connection.indexOf('switch ((Opcodes)num)');
ok(route >= 0 && logicalSwitch >= 0 && route < logicalSwitch,
   'raw 1000 is intercepted before the legacy logical opcode switch');
ok(connection.includes('isR188607Profile && CurrentAccount != null && CurrentAccount.isLogin') &&
   connection.includes('SeasonPassR188607Handle.HandleProtocol(this, packetReader.Buffer)'),
   'ClientConnection invokes the capture handler only for a logged-in R188607 profile');
ok(project.includes('AgentServer.Packet\\SeasonPassR188607Handle.cs'),
   'SeasonPassR188607Handle is explicitly compiled by AgentServer.csproj');

ok(opcode.includes('eServer_ARCHIVE_ARTIFACT_EXCHANGE_ACK = 1000'),
   'legacy logical opcode 1000 remains Archive Artifact Exchange ACK');
ok(table.includes('new Entry("eServer_ARCHIVE_ARTIFACT_EXCHANGE_ACK", 1151, 1000)'),
   'legacy logical 1000 retains its existing raw-1151 TX mapping');
ok(table.includes('new Entry("eServer_STANDBY_PURCHASE_DICISION_GET_LIST_REQ", 1653, 1743)'),
   'logical 1743 retains its existing raw-1653 Standby Purchase Decision mapping');
ok(!/new Entry\("[^"]+",\s*1000,/.test(table),
   'raw 1000 is not inserted into the shared RX/TX opcode table');
ok(!/new Entry\("[^"]+",\s*1743,/.test(table),
   'raw 1743 is not inserted into the shared opcode table');
ok(table.includes('new Entry("eServer_NEW_SEASON_PASS_USER_INFO_REQ", 1199, 1805)') &&
   table.includes('new Entry("eServer_NEW_SEASON_PASS_USER_INFO_ACK", 1330, 1723)'),
   'existing Season Pass UserInfo request/ACK mappings remain unchanged');
ok(userInfoAck.includes('Opcodes.eServer_NEW_SEASON_PASS_USER_INFO_ACK'),
   'existing Season Pass UserInfo serializer remains separate from the Reward ACK');

// UpgradeBtn invokes the generic Shop service. Preserve all four existing
// R188607 raw Shop request mappings and their current handler registrations.
for (const [name, raw, logical] of [
  ['eServer_SHOP_CATEGORY_REQ', 1689, 1292],
  ['eServer_SHOP_DISPLAY_LIST_REQ', 806, 1560],
  ['eServer_SHOP_USER_BUY_COUNT_LIST_REQ', 677, 75],
  ['eServer_SHOP_USER_WISH_LIST_REQ', 1389, 1767]
]) {
  ok(table.includes('new Entry("'+name+'", '+raw+', '+logical+')'),
     'UpgradeBtn Shop bootstrap mapping '+raw+' -> '+logical);
}
ok(connection.includes('ShopHandle.Handle_GetShopCategoryList(this, b)'),
   'Shop category bootstrap reaches its existing Server handler');
ok(connection.includes('ShopHandle.Handle_GetShopDisplayList(this, b)'),
   'Shop display bootstrap reaches its existing Server handler');
ok(connection.includes('ShopHandle.Handle_GetUserBuyList(this, packetReader, b)'),
   'Shop user purchase-count request reaches its existing Server handler');
ok(connection.includes('UnknownHandle.Handle_FFCF01(this, b)'),
   'Shop wishlist request stays on its existing placeholder route');
ok(shopHandle.includes('Client.SendAsync(new GetShopCategoryList(last))'),
   'existing Shop category handler sends its current ACK');
ok(shopHandle.includes('Client.SendAsync(new GetShopDisplayItemList(last))') &&
   shopHandle.includes('Client.SendAsync(new GetShopBuyAddSellPriceList(last))'),
   'existing Shop display handler sends the catalogue support ACK set');
ok(unknownHandle.includes('Client.SendAsync(new UnknownPacket3(last))') &&
   unknownWishAck.includes('ns.WriteOP(Opcodes.eServer_SHOP_USER_WISH_LIST_ACK)') &&
   unknownWishAck.includes('ns.Write(0L)'),
   'wishlist route remains the known empty placeholder response, not a fabricated catalogue');

console.log('R188607 New Season Pass reward raw-1000 capture acceptance: PASS');
console.log('INFO: raw 1000 GetBtn is consumed for capture only; raw 1743 Reward ACK and persistence remain unimplemented.');
