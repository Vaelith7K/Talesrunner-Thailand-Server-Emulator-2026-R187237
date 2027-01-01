// Static acceptance for R188607 Atelier Category Group21 -> CollectionType175 refresh.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const handler = read('AgentServer/AgentServer.Packet/AtelierCategoryGroup21R188607Handle.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const project = read('AgentServer/AgentServer.csproj');
const workflow = read('.github/workflows/r187237-room-compat-build.yml');
const opcode = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const lobby = read('AgentServer/AgentServer.Packet/LobbyHandle.cs');
const group23 = read('AgentServer/AgentServer.Packet/MyAtelierGroup23R188607Handle.cs');
const parameterReport = read('reports/R188607/R188607_PointGathering_Configurable_Parameters.md');
const statusReport = read('reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md');
const featureMatrix = read('reports/R188607/R188607_Atelier_Type47_Feature_Request_Matrix.md');

ok(handler.includes('RawOuterOpcode = 2169') && handler.includes('RequestInner = 2'), 'Group21 adapter is restricted to raw2169 / inner2');
ok(handler.includes('CollectionGroup = 21') && handler.includes('CollectionType = 175'), 'Client Group21 maps to CollectionType175');
ok(handler.includes('ExpectedPacketBytes = 12') && handler.includes('packet[10] == RequestFlag'), 'only the exact inner2/group21/flag0 frame is handled');
ok(handler.includes('ProfileId, "R188607"'), 'Group21 adapter is profile-isolated');
ok(handler.includes('COUNT(DISTINCT i.fdID)') && handler.includes('i.fdType = @t') && handler.includes('AddWithValue("@t", collectionType)'), 'query counts distinct CollectionNum IDs using mapped CollectionType');
ok(handler.includes('essenitem_collectionrenewal_itemlist') && handler.includes('tblavataruser') && handler.includes('u.fdUserNum = @u') && handler.includes('i.fdUse = 1'), 'query uses owned active collection items');
ok(handler.includes('new PackedItemCollectionValueAck(collectionNumCount, last)'), 'reuses the existing ItemCollection inner5 ACK serializer');
ok(handler.includes('ackQueued=true') && handler.includes('ackSent=false reason=collection_count_query_failed'), 'success is queued and invalid/DB failure withholds ACK');
const group23Route = connection.indexOf('MyAtelierGroup23R188607Handle.Handles(wire, packetReader.Buffer)');
const group21Route = connection.indexOf('AtelierCategoryGroup21R188607Handle.Handles(wire, packetReader.Buffer)');
const inner6Route = connection.indexOf('ItemCollectionR188607Handle.Handles(wire, packetReader.Buffer)');
const logicalDispatch = connection.indexOf('switch ((Opcodes)num)');
ok(group23Route >= 0 && group21Route > group23Route && inner6Route > group21Route && logicalDispatch > inner6Route, 'Group23 and Group21 reads stay separate and precede inner6 capture/generic dispatch');
ok(connection.includes('AtelierCategoryGroup21R188607Handle.HandleProtocol(this, packetReader.Buffer, b)'), 'ClientConnection invokes Group21 adapter with frame sequence');
ok(project.includes('AtelierCategoryGroup21R188607Handle.cs'), 'new handler is explicitly compiled');
ok(workflow.includes('r188607_atelier_category_group21_type175_acceptance.js'), 'manual compatibility workflow includes the Group21 mapping test');
ok(opcode.includes('new Entry("eServer_ItemCollection_PROTOCOL", 2169, 2177)'), 'raw2169 -> logical2177 mapping remains unchanged');
ok(!opcode.includes('2169, 175') && !opcode.includes('CollectionType = 175'), 'CollectionType mapping is not placed in opcode table');
ok(group23.includes('CollectionGroup = 23') && group23.includes('CollectionType = 187'), 'Group23→187 mapping remains unchanged');
ok(lobby.includes('CountOwnedCollectionTheme(') && lobby.includes('PackedItemCollectionValueAck(bookValue, last)'), 'generic ItemCollection path remains unchanged for other themes/profiles');
ok(parameterReport.includes('| `CollectionGroup` | `21` |') && parameterReport.includes('| `TabData[0].CollectionType` | `175` |') && parameterReport.includes('fdGroup=21,fdType=175'), 'parameter report records the Client Group21/Type175 crosswalk');
ok(parameterReport.includes('2025-12-09 00:00:00') && parameterReport.includes('2027-06-11 05:00:00') && parameterReport.includes('Timezone and boundary inclusivity are not specified'), 'schedule values and timezone uncertainty are preserved');
ok(parameterReport.includes('33 rows') && parameterReport.includes('33 distinct'), 'all active Type175 rows and unique CollectionNum count are documented');
ok(statusReport.includes('Group21') && statusReport.includes('CollectionType175'), 'G01 status report records Group21 implementation');
ok(featureMatrix.includes('CollectionGroup=21') && featureMatrix.includes('CollectionType=175'), 'Type47 feature matrix records Group21 route');

console.log('R188607 Atelier CollectionGroup21 -> CollectionType175 acceptance: PASS');
console.log('INFO: source assertions only; deployed DB counts, Node execution, Release build and live Client ACK consumption remain unverified.');