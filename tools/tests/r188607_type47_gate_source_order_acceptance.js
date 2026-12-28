'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const login = read('AgentServer/AgentServer.Holders/LoginTrafficManager.cs');
const auction = read('AgentServer/AgentServer.Packet/TRAuctionR188607Handle.cs');
const pointGathering = read('AgentServer/AgentServer.Packet/PointGatheringR188607Handle.cs');
const loginHandle = read('AgentServer/AgentServer.Packet/LoginHandle.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const event = read('AgentServer/AgentServer.Packet/CompetitionEventHandle.cs');
const serializer = read('AgentServer/AgentServer.Packet.Send/CompetitionEvent_PartyUserInfo.cs');
const loginAck = read('AgentServer/AgentServer.Packet.Send/LoginUserInfo.cs');
const report = read('reports/R188607/R188607_Lobby_Event_Control_Separation_Type47.md');
const gateParams = read('reports/R188607/R188607_Type47_Gate_Configurable_Parameters.md');
const selectorParams = read('reports/R188607/R188607_Lobby_Channel_Selector_Configurable_Parameters.md');
const settingsHolder = read('AgentServer/AgentServer.Holders/ServerSettingHolder.cs');
const startup = read('AgentServer/AgentServer/Form1.cs');

const load = login.indexOf('CompetitionEventHandle.LoadPartyOntoAccount(currentAccount, traceR188607Type47, Client.ConnectionId, Client.session);');
const loginOk = login.indexOf('Client.SendAsync(new LoginUserInfo(currentAccount, logininfo, last));');
const replay = login.indexOf('CompetitionEventHandle.SendAlreadyJoinedAtLogin(Client, last);');
ok(load >= 0 && loginOk > load && replay > loginOk,
   'login must load persisted party state, send LOGIN_OK, then replay PartyUserInfo in that order');

ok(login.includes('User.PartyType = mySqlCommandHelper.GetShort("partyType");'),
   'usp_login partyType must be recorded as the initial Account.PartyType source');
ok(login.includes('LoadPartyOntoAccount(currentAccount, traceR188607Type47, Client.ConnectionId, Client.session);') &&
   login.includes('traceR188607Type47 = string.Equals(Client.Profile.ProfileId, "R188607"'),
   'only the R188607 login path enables detailed Type47 PartyType provenance tracing');
ok(loginHandle.includes('LoginTrafficManager.LoginProcess(Client, last);'),
   'successful LOGIN_REQ must enter LoginProcess from the ClientConnection receive actor');
ok(connection.includes('public class ClientConnection : ReceiveActor'),
   'login packet submissions must originate from the ClientConnection actor');
ok(connection.includes('_connection.Tell(Tcp.Write.Create(ByteString.FromBytes(EncryptPacket(packet.ToArray()))));'),
   'SendAsync must submit the encrypted packet to the same TCP connection actor');
ok(event.includes('short loginPartyType = account.PartyType;') &&
   event.includes('bool persistedPartyApplied = persistedPartyFound && party > 0;'),
   'persisted party state must be treated as a positive override, not the only PartyType source');
ok(event.includes('persistedPartyLookupSucceeded={PersistedPartyLookupSucceeded}') &&
   event.includes('source={Source}') &&
   event.includes('"UserCompetitionEventPartyInfo" : "usp_login.partyType"'),
   'R188607 diagnostics must distinguish persisted-row override from the usp_login fallback');
ok(event.includes('reason=effective-partyType-not-positive') &&
   event.includes('partyUserInfoSent=true source=effective-account-partyType'),
   'PartyUserInfo send diagnostics must describe effective Account.PartyType, not assume a DB row');
const eventCompact = event.replace(/\s+/g, ' ');
ok(eventCompact.includes('TryLoadExistingParty( int UserNum, out int joinPartyType, out int SubPartyType, out bool lookupSucceeded)'),
   'the R188607 trace must distinguish lookup failure from an ordinary no-row result, independent of source line wrapping');
ok(event.includes('account.UserNum, out int party, out int sub, out bool persistedPartyLookupSucceeded'),
   'PartyType source must remain the persisted UserCompetitionEventPartyInfo lookup');
const queryStart = event.indexOf('SELECT fdPartyType, IFNULL(fdSubPartyType,0) AS fdSubPartyType FROM UserCompetitionEventPartyInfo');
const queryEnd = event.indexOf('ORDER BY fdJoinDateTime DESC LIMIT 1', queryStart);
ok(queryStart >= 0 && queryEnd > queryStart,
   'PartyType lookup must preserve the current latest-join row selection and field source');
ok(event.includes('account.PartyType = (short)party;'),
   'loaded PartyType must be copied from the persisted row, not hardcoded');
ok(event.includes('Client.SendAsync(new CompetitionEvent_PartyUserInfo(account.PartyType, sub, info, last));'),
   'login replay must serialize the account PartyType and resolved sub-party type');
ok(event.includes('R188607 Type47 PartyType resolution connectionId={ConnectionId} session={Session} user={UserNum} loginPartyType={LoginPartyType}') &&
   event.includes('effectivePartyType={EffectivePartyType} source={Source}'),
   'R188607 resolution trace must log the initial and effective PartyType plus source');
ok(event.includes('R188607 Type47 gate context queued connectionId={ConnectionId} session={Session} user={UserNum} partyType={PartyType} subPartyType={SubPartyType} partyUserInfoSent=true source=effective-account-partyType') &&
   event.includes('partyUserInfoSent=false reason=effective-partyType-not-positive'),
   'login replay diagnostics must reflect the effective PartyType send condition');

const status = serializer.indexOf('ns.Write(0);');
const party = serializer.indexOf('ns.Write((short)PartyType);');
const sub = serializer.indexOf('ns.Write((short)SubPartyType);');
ok(status >= 0 && party > status && sub > party,
   'PartyUserInfo wire order must remain status, PartyType Int16, SubPartyType Int16');
ok(!/ns\.Write\s*\(\s*\(short\)\s*14[89]\s*\)/.test(loginAck),
   'LOGIN_OK must not force TeamIndex 148/149 into an unverified field');
const gateComment = loginAck.indexOf('R188607 LOGIN_OK parser reads a UInt16 into CNetClientManager+0x9788');
const gateBlock = gateComment >= 0 ? loginAck.slice(gateComment, gateComment + 700) : '';
ok(/ns\.Write\(0\);\s*ns\.Write\(\(byte\)0\);/.test(gateBlock),
   'LOGIN_OK must keep the two-byte Client Type47 field zero across the Int32/byte boundary');
ok(/ns\.Write\(\(byte\)0\);[\s\S]{0,260}?ns\.Write\(0\);[\s\S]{0,80}?ns\.Write\(0\);[\s\S]{0,80}?ns\.Write\(nowMs\);/.test(gateBlock),
   'the following eight-byte HackAlarm guard must remain two zero Int32 values');
ok(event.includes('private static void TraceR188607Type47GateWrite(') &&
   event.includes('client.Profile.ProfileId, "R188607"') &&
   event.includes('connectionId={ConnectionId} session={Session}') &&
   event.includes('client.ConnectionId, client.session') &&
   event.includes('"PartyJoin_ACK"') && event.includes('"PartyJoin_PartyUserInfo_ACK"') &&
   event.includes('"Login_PartyUserInfo_ACK"') && event.includes('"Handle_PartyUserInfo_REQ"') &&
   event.includes('"PartyJoin_alreadyJoined_PartyUserInfo_ACK"'),
   'R188607 diagnostics must be profile-isolated and identify every Server PartyType writer packet path');
const partyJoinAckTrace = event.indexOf('TraceR188607Type47GateWrite(Client, joinPartyType, SubPartyType, "PartyJoin_ACK")');
const partyJoinAckSend = event.indexOf('Client.SendAsync(new CompetitionEvent_PartyJoinOK(result, joinPartyType, SubPartyType, exinfo, last))');
ok(partyJoinAckTrace >= 0 && partyJoinAckSend > partyJoinAckTrace,
   'successful PartyJoin ACK must be traced immediately before its send');
const alreadyJoinedTrace = event.indexOf('TraceR188607Type47GateWrite(Client, joinPartyType, SubPartyType, "PartyJoin_alreadyJoined_PartyUserInfo_ACK")');
const alreadyJoinedSend = event.indexOf('Client.SendAsync(new CompetitionEvent_PartyUserInfo(joinPartyType, SubPartyType, existingInfo, last))');
ok(alreadyJoinedTrace >= 0 && alreadyJoinedSend > alreadyJoinedTrace,
   'already-joined PartyUserInfo writer must be traced before its send');
const newPartyInfoTrace = event.indexOf('TraceR188607Type47GateWrite(Client, joinPartyType, SubPartyType, "PartyJoin_PartyUserInfo_ACK")');
const newPartyInfoSend = event.indexOf('Client.SendAsync(new CompetitionEvent_PartyUserInfo(joinPartyType, SubPartyType, partyUserInfo, last))');
ok(newPartyInfoTrace >= 0 && newPartyInfoSend > newPartyInfoTrace,
   'new-join PartyUserInfo writer must be traced before its send');
const requestPartyInfoTrace = event.indexOf('TraceR188607Type47GateWrite(Client, partyType, SubPartyType, "Handle_PartyUserInfo_REQ")');
const requestPartyInfoSend = event.indexOf('Client.SendAsync(new CompetitionEvent_PartyUserInfo(partyType, SubPartyType, CompetitionPartyInfo, last))');
ok(requestPartyInfoTrace >= 0 && requestPartyInfoSend > requestPartyInfoTrace,
   'explicit PartyUserInfo response writer must be traced before its send');
const loginPartyInfoTrace = event.indexOf('TraceR188607Type47GateWrite(Client, account.PartyType, sub, "Login_PartyUserInfo_ACK")');
const loginPartyInfoSend = event.indexOf('Client.SendAsync(new CompetitionEvent_PartyUserInfo(account.PartyType, sub, info, last))');
ok(loginPartyInfoTrace >= 0 && loginPartyInfoSend > loginPartyInfoTrace,
   'login PartyUserInfo writer must be traced before its send');
ok(report.includes('0x140D3F510') && report.includes('0x00960093') &&
   report.includes('TeamIndex1=148') && report.includes('PartyUserInfo parser `0x14079CC00`') &&
   report.includes('PartyJoin ACK parser `0x14079D460`'),
   'Client comparator, packed gate bounds, Atelier resource value and packet writers must remain documented');


ok(auction.includes('connectionId={ConnectionId} session={Session}') &&
   auction.includes('client.ConnectionId, client.session, client.CurrentAccount.UserNum'),
   'raw2170 TR Auction capture must expose the same connection/session correlation keys as Type47 PartyType writer logs');
ok(pointGathering.includes('connectionId={ConnectionId} session={Session}') &&
   pointGathering.includes('client.ConnectionId, client.session, client.CurrentAccount.UserNum'),
   'raw2184 child-page capture must expose the same connection/session correlation keys');


ok(gateParams.includes('CTRUserInterface::loadGUI failed! %s') &&
   gateParams.includes('gui3/2025_Atelier/Lobby/2025_Atelier_Lobby.gui') &&
   gateParams.includes('0x140D3FFF0') &&
   gateParams.includes('0x14016CD22'),
   'Type47 acceptance must retain the proven root-GUI load path, filename, second state predicate and request-continuation boundary');
ok(report.includes('fallback object at [dialog+0x58]') &&
   report.includes('either invokes virtual +0x10 to deactivate or exits through the epilogue'),
   'Type47 false-predicate behavior must preserve the disassembled fallback branch instead of assuming unconditional deactivation');


ok(gateParams.includes('full disassembly scan') &&
   gateParams.includes('0x14081BB70') &&
   gateParams.includes('0x14081BE2F') &&
   gateParams.includes('mask 0x100') &&
   gateParams.includes('mask 0x2'),
   'Type47 regression guard must preserve the distinction between UI-root mask 0x2 and rectangle-helper mask 0x100');


ok(gateParams.includes('0x1416D6820') && gateParams.includes('0x1416D6949') && gateParams.includes('0x141F613F0') && gateParams.includes('0x140029BC0') && gateParams.includes('the proposed update-order dependency is withdrawn'), 'Type47 gate report must document the Dialog constructor flag source, concrete vtable no-op, and withdrawal of the timing hypothesis');
ok(gateParams.includes('parent-index DWORD at file offset 0x62 is 0xFFFFFFFF') && gateParams.includes('descriptor +0x110') && gateParams.includes('cannot take the pre-existing-object reuse path'), 'Type47 gate report must preserve the Atelier root descriptor and zero-reuse-key proof');

const settingLoadAt = startup.indexOf('ServerSettingHolder.LoadServerSettingInfo();');
const loginTrafficInitAt = startup.indexOf('LoginTrafficManager.Init();');
ok(settingLoadAt >= 0 && loginTrafficInitAt > settingLoadAt,
   'AgentServer must load the ServerSetting snapshot before LoginTrafficManager starts');

ok(settingsHolder.includes('SELECT fdKey, fdValue, fdOnlyServerSetting FROM tblserversettinginfo') &&
   settingsHolder.includes('Key = mySqlDataReader["fdKey"].ToString().Replace(" ", "")') &&
   settingsHolder.includes('Value = mySqlDataReader["fdValue"] == DBNull.Value ? string.Empty : mySqlDataReader["fdValue"].ToString()') &&
   settingsHolder.includes('OnlyServerSetting = Convert.ToBoolean(mySqlDataReader["fdOnlyServerSetting"])'),
   'ServerSetting source fields must remain traceable to tblserversettinginfo fdKey/fdValue/fdOnlyServerSetting');

const packetBuilderStart = settingsHolder.indexOf('private static void BuildClientSettingPacket()');
const packetBuilderEnd = settingsHolder.indexOf('public static IEnumerable<SettingInfo> LobbyWireSettings()', packetBuilderStart);
const packetBuilder = packetBuilderStart >= 0 && packetBuilderEnd > packetBuilderStart
   ? settingsHolder.slice(packetBuilderStart, packetBuilderEnd) : '';
ok(packetBuilder.includes('ServerSettingList.Where((SettingInfo w) => !w.OnlyServerSetting).ToList()') &&
   packetBuilder.includes('packetWriter.WriteOP(Opcodes.eServer_GET_SERVERSETTING_INFO_ACK)') &&
   packetBuilder.includes('packetWriter.Write(wireSettings.Count)') &&
   packetBuilder.includes('WriteBIG5Fixed_shortSize(item2.Key ?? string.Empty)') &&
   packetBuilder.includes('WriteBIG5Fixed_shortSize(item2.Value ?? string.Empty)') &&
   packetBuilder.includes('DBInit.GameServerSetting = packetWriter.ToArray()'),
   'raw193 builder must send only Client-visible settings with Int32 count and the two length-prefixed key/value strings');

ok(settingsHolder.includes('EnsureClientVisibleRuntimeDefaultSetting("useCompetitionEvent", "34");'),
   'missing useCompetitionEvent rows must be seeded with the Client-proven Type47 event type 34');
const clientDefaultStart = settingsHolder.indexOf('private static bool EnsureClientVisibleRuntimeDefaultSetting(');
const clientDefaultEnd = settingsHolder.indexOf('private static void UpsertRuntimeSetting(', clientDefaultStart);
const clientDefaultHelper = clientDefaultStart >= 0 && clientDefaultEnd > clientDefaultStart
   ? settingsHolder.slice(clientDefaultStart, clientDefaultEnd) : '';
ok(clientDefaultHelper.includes('StringComparison.OrdinalIgnoreCase') &&
   clientDefaultHelper.includes('return false;') &&
   clientDefaultHelper.includes('ServerSettingList.Add(new SettingInfo') &&
   clientDefaultHelper.includes('OnlyServerSetting = false') &&
   !clientDefaultHelper.includes('InsertSetting(') &&
   clientDefaultHelper.includes('Value = value'),
   'the R188607 runtime-only Type47 default must be added only for a missing key and must be Client-visible');
ok(settingsHolder.includes('EnsureDefaultSetting("competitionEventOn", "true");') &&
   settingsHolder.includes('InsertSetting(key, value, onlyServer: true)'),
   'competitionEventOn must remain a separate Server-only default, not be conflated with useCompetitionEvent');
const loadSettingsAt = settingsHolder.indexOf('ReadSettingsFromDb();');
const clientDefaultAt = settingsHolder.indexOf('EnsureClientVisibleRuntimeDefaultSetting("useCompetitionEvent", "34");');
const buildClientSettingsAt = settingsHolder.indexOf('BuildClientSettingPacket();');
const loadDbInfoAt = settingsHolder.indexOf('LoadDBInfo();');
ok(loadSettingsAt >= 0 && clientDefaultAt > loadSettingsAt &&
   buildClientSettingsAt > clientDefaultAt && loadDbInfoAt > buildClientSettingsAt,
   'the R188607-only missing-key default must enter the in-memory list before raw193 is built and ServerSettings is parsed');
ok(!clientDefaultHelper.includes('InsertSetting(') && !clientDefaultHelper.includes('MySqlCommand'),
   'the R188607-only default must stay memory-only and must not leak into the shared database for R187237');
ok(settingsHolder.includes('if (string.Equals(Conf.ClientProfileId, "R188607", StringComparison.OrdinalIgnoreCase))'),
   'the Type47 default must be scoped to the selected R188607 runtime profile');
ok(settingsHolder.includes('EnsureDefaultSetting("competitionEventOn", "true");') &&
   settingsHolder.includes('InsertSetting(key, value, onlyServer: true)'),
   'competitionEventOn must remain a separate Server-only default, not be conflated with useCompetitionEvent');
ok(gateParams.includes('Required parsed value') &&
   gateParams.includes('CNetClientManager+0x93C8') &&
   gateParams.includes('raw193') &&
   gateParams.includes('atoi(value_string) == 34'),
   'Type47 regression guard must tie the missing-only Server default to the exact Client raw193 setting gate');
ok(settingsHolder.includes('case "useCompetitionEvent":') &&
   settingsHolder.includes('ServerSettings.useCompetitionEvent = Convert.ToInt32(serverSetting.Value);'),
   'the separate Server-side useCompetitionEvent mapping must remain distinct from the Client wire filter');

const settingSendAt = login.indexOf('Client.SendAsync(new NP_Byte(DBInit.GameServerSetting));');
const settingMarkerAt = login.indexOf('TraceR188607Type47ServerSetting');
const settingGuardAt = settingMarkerAt >= 0 ? login.lastIndexOf('if (traceR188607Type47)', settingMarkerAt) : -1;
const settingLogBlock = settingGuardAt >= 0 && settingSendAt > settingMarkerAt
   ? login.slice(settingGuardAt, settingSendAt) : '';
ok(settingGuardAt >= 0 && settingMarkerAt < settingSendAt &&
   settingLogBlock.includes('SettingInfo useCompetitionSetting') &&
   settingLogBlock.includes('"Missing"') &&
   settingLogBlock.includes('"ServerOnly"') &&
   settingLogBlock.includes('"ClientVisible"') &&
   settingLogBlock.includes('useCompetitionSetting.Value') &&
   settingLogBlock.includes('useCompetitionSetting.OnlyServerSetting') &&
   settingLogBlock.includes('ServerSettingHolder.ServerSettingList.Count(s => !s.OnlyServerSetting)') &&
   settingLogBlock.includes('source={4}') &&
   settingLogBlock.includes('logicalOpcode=1200 expectedRaw=193 packetBytes={8}') &&
   settingLogBlock.includes('settingSource = ServerSettingHolder.R188607UseCompetitionEventRuntimeDefaultApplied'),
   'R188607-only setting diagnostic must record the cached snapshot immediately before raw193 send');
ok(login.includes('string settingSource = ServerSettingHolder.R188607UseCompetitionEventRuntimeDefaultApplied') &&
   login.includes('"R188607RuntimeDefault" : "DatabaseRow"'),
   'the per-login raw193 diagnostic must distinguish the memory-only fallback from a stored DB row');
ok(settingsHolder.includes('public static bool R188607UseCompetitionEventRuntimeDefaultApplied { get; private set; }') &&
   settingsHolder.includes('R188607UseCompetitionEventRuntimeDefaultApplied = false;') &&
   settingsHolder.includes('R188607UseCompetitionEventRuntimeDefaultApplied =\n\t\t\t\t\tEnsureClientVisibleRuntimeDefaultSetting'),
   'runtime-default provenance must reset at startup and reflect whether the missing-only fallback was applied');
ok(settingLogBlock.includes('Client.Profile.ProfileId') &&
   settingLogBlock.includes('Client.ConnectionId') &&
   settingLogBlock.includes('Client.session'),
   'the setting snapshot log must remain profile/session correlated and isolated to R188607');

ok(selectorParams.includes('## 10.7 Startup snapshot and admin-edit refresh boundary') &&
   selectorParams.includes('## 10.8 R188607-only per-login diagnostic added') &&
   selectorParams.includes('TraceR188607Type47ServerSetting') &&
   selectorParams.includes('This log observes the in-memory snapshot'),
   'the separate configurable-parameter report must retain the cache lifecycle and diagnostic evidence boundary');


console.log('R188607 Type47 gate source-order and ServerSetting producer/consumer acceptance: PASS');
console.log('INFO: this is a static source guard only; persisted DB value, Client receipt and live Type47 activation remain unverified.');
