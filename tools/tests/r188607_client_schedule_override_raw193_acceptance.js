'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
const checks = [];
function ok(value, message) {
  if (!value) throw new Error('FAIL: ' + message);
  checks.push(message);
}

const holder = read('AgentServer/AgentServer.Holders/ServerSettingHolder.cs');
const login = read('AgentServer/AgentServer.Holders/LoginTrafficManager.cs');
const npByte = read('AgentServer/AgentServer.Packet.Send/NP_Byte.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const map = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const broadMap = read('AgentServer/AgentServer.Structuring.Opcode/R188607BroadTestMappingSet.cs');
const txResolver = read('AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs');
const profile = read('AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs');
const settingUi = read('AgentServer/AgentServer/ServerSettingManager.cs');

const readStart = holder.indexOf('private static void ReadSettingsFromDb()');
const readEnd = holder.indexOf('private static bool InsertSetting', readStart);
const readDb = holder.slice(readStart, readEnd);
ok(readDb.includes('SELECT fdKey, fdValue, fdOnlyServerSetting FROM tblserversettinginfo'),
   'ServerSettingHolder reads key/value/client-visibility fields from tblserversettinginfo');
ok(readDb.includes('Key = mySqlDataReader["fdKey"]') &&
   readDb.includes('Value = mySqlDataReader["fdValue"]') &&
   readDb.includes('OnlyServerSetting = Convert.ToBoolean(mySqlDataReader["fdOnlyServerSetting"])'),
   'DB row values and fdOnlyServerSetting are kept in the in-memory SettingInfo');

const loadStart = holder.indexOf('public static void LoadServerSettingInfo()');
const loadEnd = holder.indexOf('private static void ReadSettingsFromDb()', loadStart);
const load = holder.slice(loadStart, loadEnd);
ok(load.includes('ReadSettingsFromDb();'),
   'startup load refreshes ServerSettingList from DB before building Client packet');
ok(load.includes('EnsureDefaultSetting("competitionEventOn", "true")') &&
   load.includes('EnsureClientVisibleRuntimeDefaultSetting("useCompetitionEvent", "34")'),
   'known G01 runtime defaults remain limited to competitionEventOn/useCompetitionEvent');
ok(!load.includes('ClientScheduleOpen_Test'),
   'ClientScheduleOpen_Test is not auto-seeded or forced by LoadServerSettingInfo');

const buildStart = holder.indexOf('private static void BuildClientSettingPacket()');
const buildEnd = holder.indexOf('public static IEnumerable<SettingInfo> LobbyWireSettings()', buildStart);
const build = holder.slice(buildStart, buildEnd);
ok(build.includes('ServerSettingList.Where((SettingInfo w) => !w.OnlyServerSetting).ToList()'),
   'only rows with fdOnlyServerSetting=false enter the Client settings packet');
ok(build.includes('s.Key.Equals("ClientScheduleOpen_Test", StringComparison.OrdinalIgnoreCase)'),
   'R188607 startup log inspects the exact shared ClientScheduleOpen_Test key');
ok(build.includes('state={State} value={Value} fdOnlyServerSetting={OnlyServerSetting} includedInRaw193={Included}'),
   'R188607 startup log distinguishes Missing/ServerOnly/ClientVisible and records its value');
ok(build.includes('packetWriter.WriteOP(Opcodes.eServer_GET_SERVERSETTING_INFO_ACK);') &&
   build.includes('packetWriter.Write(wireSettings.Count);'),
   'settings packet starts with logical ACK opcode followed by Int32 setting count');
ok(build.includes('packetWriter.WriteBIG5Fixed_shortSize(item2.Key ?? string.Empty);') &&
   build.includes('packetWriter.WriteBIG5Fixed_shortSize(item2.Value ?? string.Empty);'),
   'every Client-visible setting is serialized as a length-prefixed key/value pair');

ok(npByte.includes('ns.Write(value, 0, value.Length);'),
   'NP_Byte carries the prebuilt settings byte array without changing its inner bytes');
ok(login.includes('Client.SendAsync(new NP_Byte(DBInit.GameServerSetting));'),
   'LoginTrafficManager sends the cached Client settings packet during LoginProcess');

const enumLine = opcodes.split(/\r?\n/).find(line => /eServer_GET_SERVERSETTING_INFO_ACK\s*=/.test(line));
ok(enumLine && /eServer_GET_SERVERSETTING_INFO_ACK\s*=\s*1200/.test(enumLine),
   'legacy AgentServer enum value for GET_SERVERSETTING_INFO_ACK is logical 1200');
ok(map.includes('public Entry(string name,ushort raw,ushort logical)'),
   'R188607 manifest Entry argument order is RawWire then Logical');
ok(map.includes('new Entry("eServer_GET_SERVERSETTING_INFO_ACK", 193, 1200)'),
   'R188607 GET_SERVERSETTING_INFO_ACK mapping is raw193 to logical1200');
ok(broadMap.includes('AddUnique(rx,e.RawWire,e.Logical,"RX")') &&
   broadMap.includes('AddUnique(tx,e.Logical,e.RawWire,"TX")'),
   'broad mapping derives RX raw-to-logical and TX logical-to-raw directions');

const resolveStart = txResolver.indexOf('public ushort Resolve(ushort logicalOp, out bool mappingApplied)');
const resolveEnd = txResolver.indexOf('/// <summary>Production resolver', resolveStart);
const resolve = txResolver.slice(resolveStart, resolveEnd);
ok(resolve.includes('_logicalToRaw.TryGetValue(logicalOp, out raw)') &&
   resolve.includes('return raw;'),
   'TX resolver translates a logical opcode to its raw wire value');
ok(txResolver.includes('FromBroadTestManifest(txTranslationEnabled, profileId)'),
   'broad R188607 TX set is selected when broad mapping mode is enabled');
ok(profile.includes('if (!broadSystemMappings)') &&
   profile.includes('OpcodeTxResolver.FromBroadTestManifest(txTranslationEnabled, profileId)'),
   'ProtocolProfile selects the broad inverse TX map from the runtime configuration');

const sendStart = connection.indexOf('public void SendAsync(NetPacket packet)');
const sendEnd = connection.indexOf('public bool SendAsyncRaw', sendStart);
const send = connection.slice(sendStart, sendEnd);
ok(send.includes('EncryptPacket(packet.ToArray())'),
   'SendAsync(NetPacket) applies the ordinary outer TX translation path');
const encryptStart = connection.indexOf('private byte[] EncryptPacket(byte[] packet, bool applyOuterOpcodeTranslation = true)');
const encryptEnd = connection.indexOf('public void ClientConnection_DisconnectedEvent()', encryptStart);
const encrypt = connection.slice(encryptStart, encryptEnd);
ok(encrypt.includes('Profile.Tx.Resolve(logicalOp, out txMappingApplied)') &&
   encrypt.includes('copy[0] = (byte)(wireOp & 0xFF)') &&
   encrypt.includes('copy[1] = (byte)((wireOp >> 8) & 0xFF)'),
   'egress applies R188607 TX mapping to the settings ACK before framing/encryption');

const uiStart = settingUi.indexOf('private byte EditSetting(');
const uiEnd = settingUi.indexOf('private void button1_Click', uiStart);
const uiEdit = settingUi.slice(uiStart, uiEnd);
ok(uiEdit.includes('UPDATE tblserversettinginfo SET fdValue') &&
   !uiEdit.includes('ServerSettingHolder.LoadServerSettingInfo') &&
   !uiEdit.includes('BuildClientSettingPacket'),
   'ServerSettingManager edits DB but does not rebuild the cached in-memory Client packet');

console.log('PASS: ' + checks.length + ' R188607 ClientScheduleOpen_Test/raw193 source assertions.');
for (const check of checks) console.log(' - ' + check);
console.log('INFO: source-level acceptance only; no DB value or live R188607 setting packet was observed by this test.');
