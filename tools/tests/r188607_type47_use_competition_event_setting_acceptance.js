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

const holder = read('AgentServer/AgentServer.Holders/ServerSettingHolder.cs');
const login = read('AgentServer/AgentServer.Holders/LoginTrafficManager.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');

const loadStart = holder.indexOf('public static void LoadServerSettingInfo()');
const loadEnd = holder.indexOf('private static void ReadSettingsFromDb()', loadStart);
const load = holder.slice(loadStart, loadEnd);
ok(loadStart >= 0 && loadEnd > loadStart, 'ServerSetting startup loader exists');
const readAt = load.indexOf('ReadSettingsFromDb();');
const profileAt = load.indexOf('string.Equals(Conf.ClientProfileId, "R188607"');
const defaultAt = load.indexOf('EnsureClientVisibleRuntimeDefaultSetting("useCompetitionEvent", "34")');
const buildAt = load.indexOf('BuildClientSettingPacket();');
ok(readAt >= 0 && profileAt > readAt && defaultAt > profileAt && buildAt > defaultAt,
   'R188607 raw193 fallback is added after DB read and before the cached client packet is built');

const helperStart = holder.indexOf('private static bool EnsureClientVisibleRuntimeDefaultSetting');
const helperEnd = holder.indexOf('private static void UpsertRuntimeSetting', helperStart);
const helper = holder.slice(helperStart, helperEnd);
ok(helperStart >= 0 && helperEnd > helperStart,
   'Client-visible runtime-default helper exists');
ok(helper.includes('ServerSettingList.Any((SettingInfo s) => s.Key.Equals(key, StringComparison.OrdinalIgnoreCase))') &&
   helper.includes('return false;'),
   'an explicit database key suppresses the fallback rather than being silently overwritten');
ok(helper.includes('Key = key,') && helper.includes('Value = value,') &&
   helper.includes('OnlyServerSetting = false'),
   'missing-key fallback is added to the in-memory list as Client-visible');
ok(!/INSERT\s+INTO|UPDATE\s+tblserversettinginfo/i.test(helper),
   'R188607 fallback is memory-only and does not mutate the shared settings table');

const packetStart = holder.indexOf('private static void BuildClientSettingPacket()');
const packetEnd = holder.indexOf('public static IEnumerable<SettingInfo> LobbyWireSettings()', packetStart);
const packetBuilder = holder.slice(packetStart, packetEnd);
ok(packetStart >= 0 && packetEnd > packetStart,
   'raw193 client-setting packet builder exists');
ok(packetBuilder.includes('ServerSettingList.Where((SettingInfo w) => !w.OnlyServerSetting).ToList()'),
   'only settings not marked ServerOnly enter the raw193 client packet');
ok(packetBuilder.includes('packetWriter.WriteOP(Opcodes.eServer_GET_SERVERSETTING_INFO_ACK);') &&
   packetBuilder.includes('packetWriter.Write(wireSettings.Count);') &&
   packetBuilder.includes('packetWriter.WriteBIG5Fixed_shortSize(item2.Key') &&
   packetBuilder.includes('packetWriter.WriteBIG5Fixed_shortSize(item2.Value'),
   'raw193 packet writes logical opcode, client-visible count, then key/value strings');

const logAt = login.indexOf('TraceR188607Type47ServerSetting');
const sendAt = login.indexOf('Client.SendAsync(new NP_Byte(DBInit.GameServerSetting));', logAt);
ok(logAt >= 0 && sendAt > logAt,
   'per-login TypeID47 setting diagnostic occurs before the cached settings packet is submitted');
for (const token of [
  'key=useCompetitionEvent',
  'state={3}',
  'source={4}',
  'value={5}',
  'fdOnlyServerSetting={6}',
  'clientWireSettingCount={7}',
  'logicalOpcode=1200 expectedRaw=193'
]) {
  ok(login.slice(logAt, sendAt).includes(token),
     'per-login diagnostic records ' + token);
}
ok(login.slice(logAt, sendAt).includes('"R188607RuntimeDefault" : "DatabaseRow"') ||
   login.slice(logAt, sendAt).includes('"R188607RuntimeDefault" : "DatabaseRow"'),
   'per-login trace distinguishes memory-only fallback from explicit DB row');

ok(opcodes.includes('new Entry("eServer_GET_SERVERSETTING_INFO_ACK", 193, 1200)'),
   'R188607 manifest maps Client raw193 to Server logical1200');

console.log('PASS: ' + checks.length + ' R188607 TypeID47 useCompetitionEvent setting checks.');
for (const check of checks) console.log(' - ' + check);
console.log('INFO: source-level acceptance only; live DB/cache/raw193/Client predicate still require runtime evidence.');
