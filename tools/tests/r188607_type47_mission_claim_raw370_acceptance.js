// R188607 Type47 Mission row GetBtn / AllGetBtn raw370 contract-gap guard.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const clientInventory = read('tools/trgame_client_opcodes_R188607.tsv');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const enums = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const broad = read('AgentServer/AgentServer.Structuring.Opcode/R188607BroadTestMappingSet.cs');
const profile = read('AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs');
const rxResolver = read('AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs');
const txResolver = read('AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const mission = read('AgentServer/AgentServer.Packet/Mission.cs');
const rowClaim = read('AgentServer/AgentServer.Packet/Type47MissionRowClaimR188607Handle.cs');
const project = read('AgentServer/AgentServer.csproj');
const missionHolder = read('AgentServer/AgentServer.Holders/MissionHolder.cs');
const rewardAck = read('AgentServer/AgentServer.Packet.Send/MissionGiveReward_ACK.cs');
const optionalAck = read('AgentServer/AgentServer.Packet.Send/UserOptionalMissionInfo_ACK.cs');

function entryLine(source, name) {
  return source.split(/\r?\n/).find(line => line.includes(name)) || '';
}

ok(entryLine(clientInventory, 'eServer_MISSION_GIVE_REWARD_FAILED_ACK').startsWith('66\t'),
   'Client inventory has the separate raw66 mission-give-reward failed ACK');
ok(entryLine(clientInventory, 'eServer_MISSION_GIVE_REWARD_REQ').startsWith('370\t'),
   'Client inventory confirms raw370 is the mission-give-reward request');
ok(entryLine(clientInventory, 'eServer_MISSION_GIVE_REWARD_ACK').startsWith('629\t'),
   'Client inventory confirms raw629 is the success ACK');
ok(entryLine(clientInventory, 'eServer_MISSION_GIVE_REWARD_STEP_REQ').startsWith('1651\t') &&
   entryLine(clientInventory, 'eServer_MISSION_GIVE_REWARD_STEP_ACK').startsWith('836\t') &&
   entryLine(clientInventory, 'eServer_MISSION_GIVE_REWARD_STEP_FAILED_ACK').startsWith('1851\t'),
   'raw1651/836/1851 remain a separate MissionGiveRewardStep family');

ok(table.includes('new Entry("eServer_MISSION_GIVE_REWARD_REQ", 370, 733)'),
   'raw370 is only a candidate profile translation to logical733');
ok(table.includes('new Entry("eServer_MISSION_GIVE_REWARD_ACK", 629, 840)'),
   'raw629 is only a candidate profile translation from logical840');
ok(!table.includes('new Entry("eServer_MISSION_GIVE_REWARD_FAILED_ACK"'),
   'raw66 failed ACK has no R188607 profile-table entry yet');
ok(enums.includes('eServer_MISSION_GIVE_REWARD_REQ = 733') &&
   enums.includes('eServer_MISSION_GIVE_REWARD_ACK = 840') &&
   !enums.includes('eServer_MISSION_GIVE_REWARD_FAILED_ACK'),
   'current logical enum has request/success only; no failed-ACK enum');

const approvedRx = table.slice(table.indexOf('ApprovedRxEntries'));
const approvedTx = table.slice(table.indexOf('ApprovedTxEntries'));
ok(!/KeyValuePair<ushort,ushort>\(370,\s*733\)/.test(approvedRx),
   'raw370→logical733 is not explicitly production-approved');
ok(!/KeyValuePair<ushort,ushort>\(840,\s*629\)/.test(approvedTx),
   'logical840→raw629 is not explicitly production-approved');
ok(profile.includes('broadSystemMappings') &&
   profile.includes('FromManifest(rxTranslationEnabled, profileId)') &&
   profile.includes('FromBroadTestManifest(rxTranslationEnabled, profileId)'),
   'ProtocolProfile keeps explicit manifest and broad-test paths distinct');
ok(broad.includes('foreach(var e in R188607OpcodeTable.All)') ||
   broad.includes('foreach (var e in R188607OpcodeTable.All)'),
   'broad-test mapping is built from the full R188607 profile table');
ok(rxResolver.includes('R188607OpcodeTable.ApprovedRxEntries') &&
   rxResolver.includes('R188607BroadTestMappingSet.RxEntries') &&
   txResolver.includes('R188607OpcodeTable.ApprovedTxEntries') &&
   txResolver.includes('R188607BroadTestMappingSet.TxEntries'),
   'RX/TX resolvers select explicit approval lists or broad-test lists separately');

ok(rowClaim.includes('RawOuterOpcode = 370') && rowClaim.includes('MissionKind = 9'),
   'fail-closed adapter is restricted to the proven raw370 mission-kind-9 request');
ok(rowClaim.includes('ReadInt32LE(packet, 6)') && rowClaim.includes('rowKey={RowKey}'),
   'adapter captures the second Int32 row key without assigning an unproven meaning');
ok(rowClaim.includes('connectionId={ConnectionId} session={Session}') &&
   rowClaim.includes('candidateRawSuccessAck=629 candidateRawFailureAck=66'),
   'capture logs connection identity and labels raw629/raw66 as candidates only');
ok(rowClaim.includes('ackSent=false dbMutation=false') && !rowClaim.includes('SendAsync(') &&
   !rowClaim.includes('SendAsyncRaw(') &&
   !/MySqlConnection|MySqlCommand|ExecuteNonQuery|ExecuteScalar|mission_GiveRewardEx/.test(rowClaim),
   'adapter sends no ACK and performs no DB/reward mutation');
ok(project.includes('AgentServer.Packet\\Type47MissionRowClaimR188607Handle.cs'),
   'new raw370 guard is compiled by AgentServer.csproj');

const rowGuard = connection.indexOf('Type47MissionRowClaimR188607Handle.Handles(wire, packetReader.Buffer)');
const route = connection.indexOf('case Opcodes.eServer_MISSION_GIVE_REWARD_REQ:');
const call = connection.indexOf('Mission.Handle_MissionGiveReward(this, packetReader, b)', route);
ok(rowGuard >= 0 && route > rowGuard && call > route,
   'R188607 kind-9 raw370 is intercepted before logical733 legacy Mission reward dispatch');
ok(connection.includes('Type47MissionRowClaimR188607Handle.HandleProtocol(this, packetReader.Buffer)'),
   'ClientConnection invokes the R188607 raw370 guard');

const handlerStart = mission.indexOf('public static void Handle_MissionGiveReward');
const handlerEnd = mission.indexOf('public static void Handle_GetGuildMissionList', handlerStart);
const handler = mission.slice(handlerStart, handlerEnd);
ok((handler.match(/reader.ReadLEInt32\(\)/g) || []).length >= 2,
   'Mission reward handler consumes two Int32 request values');
ok(handler.includes('mission_GiveRewardEx(currentAccount.UserNum, num, missionNum') &&
   handler.includes('if (MissionList.Count <= 0 || exinfo.Count <= 0)'),
   'existing handler calls GiveRewardEx and silently returns if either result set is empty');
ok(handler.includes('currentAccount.Mission.MissionInfo[item2].challengeState = 5'),
   'non-daily reward path indexes the in-memory Mission dictionary after procedure execution');

const userInfoStart = mission.indexOf('private static void mission_GetMissionUserInfo');
const userInfoEnd = mission.indexOf('private static void mission_GetMissionUserConditionInfo', userInfoStart);
const userInfoLoader = mission.slice(userInfoStart, userInfoEnd);
ok(userInfoLoader.includes('else if (info.MissionKind != 9)'),
   'regular mission hydration explicitly excludes MissionKind 9');

const addHandlerStart = mission.indexOf('public static void Handle_AddChallengingMission');
const addHandlerEnd = mission.indexOf('public static void Handle_RemoveChallengingMission', addHandlerStart);
const addHandler = mission.slice(addHandlerStart, addHandlerEnd);
ok(addHandler.includes('mission_AddUserMissionList(currentAccount, num, missionNum') &&
   addHandler.includes('new AddChallengingMission_ACK(num, missionNum'),
   'separate AddChallengingMission path can populate the regular mission dictionary');
const addLoaderStart = mission.indexOf('private static bool mission_AddUserMissionList');
const addLoaderEnd = mission.indexOf('public static void mission_AddUserOneDayMissionList', addLoaderStart);
const addLoader = mission.slice(addLoaderStart, addLoaderEnd);
ok(addLoader.includes('User.Mission.MissionInfo.AddOrUpdate(missionNum, info') &&
   addLoader.includes('MissionKind = missionKind'),
   'AddChallenging path stores returned missions with their requested kind, including kind9');

const kind9AddStart = missionHolder.indexOf('private static void optionalMission_addUserMission');
const kind9AddEnd = missionHolder.indexOf('private static bool collectionMission_GetUserMission', kind9AddStart);
const kind9Add = missionHolder.slice(kind9AddStart, kind9AddEnd);
ok(kind9Add.includes('usp_optionalMission_addUserMission') &&
   kind9Add.includes('Value = 9'),
   'separate optional-mission helper uses missionKind9');

ok(optionalAck.includes('UserOptionalMissionInfo.Count') &&
   optionalAck.includes('item.Key') && optionalAck.includes('item.Value'),
   'optional-mission info ACK serializes missionNum/completeCount pairs, not MissionInfo records');
ok(rewardAck.includes('ns.Write(info.type)') &&
   rewardAck.includes('ns.Write(info.id)') &&
   rewardAck.includes('ns.Write(info.count)') &&
   rewardAck.includes('ns.Write(int.MaxValue)') &&
   rewardAck.includes('ns.Write(0)'),
   'existing success serializer writes five Int32 values per reward item');

console.log('R188607 Type47 Mission raw370 contract-gap acceptance: PASS');
console.log('INFO: R188607 raw370 kind9 is captured before logical733; no mapping approval, ACK or DB mutation. raw629/raw66 parsers and live DB contract remain open.');
