// Static acceptance for the R188607 My Atelier Group 23 -> CollectionType 187 read mapping.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const handler = read('AgentServer/AgentServer.Packet/MyAtelierGroup23R188607Handle.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const project = read('AgentServer/AgentServer.csproj');
const workflow = read('.github/workflows/r187237-room-compat-build.yml');
const opcode = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const lobby = read('AgentServer/AgentServer.Packet/LobbyHandle.cs');
const status = read('reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md');
const config = read('reports/R188607/R188607_PointGathering_Configurable_Parameters.md');
const matrix = read('reports/R188607/R188607_Atelier_Type47_Feature_Request_Matrix.md');
const ackSource = read('AgentServer/AgentServer.Packet.Send/PackedEmptyAck.cs');

ok(handler.includes('RawOuterOpcode = 2169') && handler.includes('RequestInner = 2'), 'handler is restricted to raw2169 / inner2');
ok(handler.includes('CollectionGroup = 23') && handler.includes('CollectionType = 187'), 'Client Group23 is mapped to collection type 187');
ok(handler.includes('ExpectedPacketBytes = 12') && handler.includes('packet[10] == RequestFlag'), 'only exact inner2/theme23/flag0 frame is handled');
ok(handler.includes('ProfileId, "R188607"'), 'handler is R188607 profile-isolated');
ok(handler.includes('i.fdType = @t') && handler.includes('AddWithValue("@t", collectionType)'), 'database filters by CollectionType, not CollectionGroup');
ok(handler.includes('COUNT(DISTINCT i.fdID)'), 'collection totals count unique Client CollectionNum/fdID values, not duplicate inventory copies');
ok(handler.includes('private static bool TryCountOwnedCollectionType') && handler.includes('return false;'), 'unavailable DB reads are reported as failures, not successful zero counts');
ok(ackSource.includes('class PackedItemCollectionValueAck') && ackSource.includes('ns.Write(5);') && ackSource.includes('ns.Write(0);') && ackSource.includes('ns.Write(value);'), 'existing inner5 serializer writes command, status zero and scalar value');
ok(handler.includes('essenitem_collectionrenewal_itemlist') && handler.includes('tblavataruser'), 'owned collection rows are counted from the collection resource and avatar ownership');
ok(handler.includes('new PackedItemCollectionValueAck(itemCount, last)'), 'uses the existing ItemCollection inner5 value ACK serializer');
ok(handler.includes('connectionId={ConnectionId} session={Session}'), 'response diagnostics include connection/session identity');
ok(handler.includes('ackQueued=true') && handler.indexOf('client.SendAsync(new PackedItemCollectionValueAck') < handler.indexOf('ackQueued=true'), 'response is logged as queued only after SendAsync is invoked');
const failedRead = handler.indexOf('if (!TryCountOwnedCollectionType');
const withheldReturn = handler.indexOf('return true;', failedRead);
const queuedAck = handler.indexOf('client.SendAsync(new PackedItemCollectionValueAck', failedRead);
ok(failedRead >= 0 && withheldReturn > failedRead && queuedAck > withheldReturn, 'failed DB reads return before an ACK is queued');
ok(handler.includes('ackSent=false reason=collection_count_query_failed'), 'DB read failures emit a correlated no-ACK diagnostic');
ok(connection.includes('MyAtelierGroup23R188607Handle.Handles(wire, packetReader.Buffer)') && connection.includes('MyAtelierGroup23R188607Handle.HandleProtocol(this, packetReader.Buffer, b)'), 'ClientConnection invokes the exact R188607 Group23 adapter');
const groupRoute = connection.indexOf('MyAtelierGroup23R188607Handle.Handles(wire, packetReader.Buffer)');
const individualClaimRoute = connection.indexOf('ItemCollectionR188607Handle.Handles(wire, packetReader.Buffer)');
const logicalSwitch = connection.indexOf('switch ((Opcodes)num)');
ok(groupRoute >= 0 && individualClaimRoute > groupRoute && logicalSwitch > individualClaimRoute, 'Group23 read and separate inner6 claim are intercepted before generic dispatch and remain distinct');
ok(project.includes('MyAtelierGroup23R188607Handle.cs'), 'Group23 handler is explicitly included in AgentServer.csproj');
ok(workflow.includes('r188607_itemcollection_group23_type187_acceptance.js'), 'manual acceptance workflow includes the Group23 mapping test');
ok(opcode.includes('new Entry("eServer_ItemCollection_PROTOCOL", 2169, 2177)'), 'raw2169 -> logical2177 mapping remains unchanged');
ok(!opcode.includes('CollectionType = 187') && !opcode.includes('2169, 187'), 'no opcode table changes or collection data encoded in the opcode map');
ok(lobby.includes('CountOwnedCollectionTheme(') && lobby.includes('new PackedItemCollectionValueAck(bookValue, last)'), 'generic ItemCollection handling remains unchanged for other groups/profiles');
ok(status.includes('Group23') || status.includes('Group 23'), 'G01 status report documents the My Atelier Group23 route');
ok(config.includes('CollectionGroup=23') && config.includes('CollectionType=187'), 'configurable-parameter report records the separate group/type identifiers');
const group21Route = connection.indexOf('AtelierCategoryGroup21R188607Handle.Handles(wire, packetReader.Buffer)');
ok(groupRoute >= 0 && group21Route > groupRoute && individualClaimRoute > group21Route && logicalSwitch > individualClaimRoute,
   'Group23, Group21 and inner6 are isolated pre-dispatch routes before the shared logical switch');
const group23SectionStart = matrix.indexOf('### ItemCollection — raw 2169');
const group23SectionEnd = matrix.indexOf('### TR Auction — raw 2170', group23SectionStart);
const group23Section = group23SectionStart >= 0 && group23SectionEnd > group23SectionStart ? matrix.slice(group23SectionStart, group23SectionEnd) : '';
ok(group23Section.includes('MyAtelierGroup23R188607Handle') && group23Section.includes('CollectionType=187') && group23Section.includes('COUNT(DISTINCT i.fdID)') && group23Section.includes('same builder') && !group23Section.includes('Existing receive route') && !group23Section.includes('No duplicate ItemCollection handler'),
   'feature matrix must describe the current dedicated Group23 adapter, not the superseded generic route');
ok(matrix.includes('Type47 root activation vs feature-data bootstrap ACKs') && matrix.includes('none of these three responses is currently evidenced as the response that makes the parent Event page appear'),
   'feature matrix keeps parent Type47 activation distinct from raw2169/raw2170/raw2184 feature responses');


console.log('R188607 My Atelier Group23 -> CollectionType187 acceptance: PASS');
console.log('INFO: static source guard only; live DB row count and Client inner5 consumption remain unverified.');