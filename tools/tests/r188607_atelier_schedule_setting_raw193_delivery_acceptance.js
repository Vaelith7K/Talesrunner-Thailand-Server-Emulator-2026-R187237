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
const settingChange = read('AgentServer/AgentServer.Packet.Send/ServerSettingChange.cs');
const settingManager = read('AgentServer/AgentServer/ServerSettingManager.cs');
const form = read('AgentServer/AgentServer/Form1.cs');
const login = read('AgentServer/AgentServer.Holders/LoginTrafficManager.cs');
const npByte = read('AgentServer/AgentServer.Packet.Send/NP_Byte.cs');
const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const opcodeMap = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const sqlDiagnostic = read('database/diagnostics/G01_ClientScheduleOpen_Test_ReadOnly.sql');

ok(holder.includes('SELECT fdKey, fdValue, fdOnlyServerSetting FROM tblserversettinginfo'),
   'ServerSettingHolder loads key/value/client-visibility rows from tblserversettinginfo');
ok(holder.includes('Key = mySqlDataReader["fdKey"].ToString().Replace(" ", "")') &&
   holder.includes('Value = mySqlDataReader["fdValue"] == DBNull.Value ? string.Empty'),
   'DB rows preserve the setting key and value in the in-memory list');
ok(holder.includes('ServerSettingList.Where((SettingInfo w) => !w.OnlyServerSetting).ToList()'),
   'only fdOnlyServerSetting=false rows are selected for the Client setting packet');

const buildStart = holder.indexOf('private static void BuildClientSettingPacket()');
const buildEnd = holder.indexOf('public static IEnumerable<SettingInfo> LobbyWireSettings()', buildStart);
const build = holder.slice(buildStart, buildEnd);
const settingOpcodeAt = build.indexOf('packetWriter.WriteOP(Opcodes.eServer_GET_SERVERSETTING_INFO_ACK);');
const rowCountAt = build.indexOf('packetWriter.Write(wireSettings.Count);', settingOpcodeAt);
const keyAt = build.indexOf('packetWriter.WriteBIG5Fixed_shortSize(item2.Key ?? string.Empty);', rowCountAt);
const valueAt = build.indexOf('packetWriter.WriteBIG5Fixed_shortSize(item2.Value ?? string.Empty);', keyAt);
const cacheAt = build.indexOf('DBInit.GameServerSetting = packetWriter.ToArray();', valueAt);
ok(settingOpcodeAt >= 0 && rowCountAt > settingOpcodeAt && keyAt > rowCountAt &&
   valueAt > keyAt && cacheAt > valueAt,
   'raw193 payload is opcode + row count + key/value string pairs and is cached in DBInit.GameServerSetting');

ok(build.includes('Conf.ClientProfileId, "R188607", StringComparison.OrdinalIgnoreCase') &&
   build.includes('ClientScheduleOpen_Test') &&
   build.includes('"Missing"') && build.includes('"ServerOnly"') && build.includes('"ClientVisible"') &&
   build.includes('"R188607_CLIENT_SCHEDULE_OVERRIDE'),
   'R188607-only startup diagnostic records ClientScheduleOpen_Test state/value/visibility');
ok(build.includes('scheduleOverride != null && !scheduleOverride.OnlyServerSetting'),
   'diagnostic says the key is on raw193 only when the row is Client-visible');

ok(holder.includes('EnsureClientVisibleRuntimeDefaultSetting("useCompetitionEvent", "34")') &&
   !holder.includes('EnsureClientVisibleRuntimeDefaultSetting("ClientScheduleOpen_Test"'),
   'Type47 useCompetitionEvent fallback is distinct; no speculative schedule-test override is seeded');

ok(form.includes('ServerSettingHolder.LoadServerSettingInfo();'),
   'AgentServer startup loads the setting table before building the Client cache');
ok(login.includes('Client.SendAsync(new NP_Byte(DBInit.GameServerSetting));'),
   'LoginProcess sends the cached raw193 byte buffer to the Client');
ok(npByte.includes('ns.Write(value, 0, value.Length);'),
   'NP_Byte preserves the already-built opcode and row payload bytes');
ok(connection.includes('EncryptPacket(packet.ToArray())') &&
   connection.includes('Profile.Tx.Resolve(logicalOp, out txMappingApplied)'),
   'ordinary SendAsync applies the selected Client profile TX opcode translation');
ok(opcodeMap.includes('new Entry("eServer_GET_SERVERSETTING_INFO_ACK", 193, 1200)'),
   'R188607 raw193 maps from logical1200');

ok(settingChange.includes('ns.WriteOP(Opcodes.eServer_GET_SERVERSETTING_INFO_CHANGED_ACK);') &&
   settingChange.includes('ns.Write(1);') &&
   settingChange.includes('ns.WriteAnsiFixed_intSize(key);') &&
   settingChange.includes('ns.WriteAnsiFixed_intSize(value);'),
   'ServerSettingChange emits one type-1 key/value update row');
ok(opcodeMap.includes('new Entry("eServer_GET_SERVERSETTING_INFO_CHANGED_ACK", 1201, 2021)'),
   'R188607 raw1201 maps from logical2021');

const editStart = settingManager.indexOf('private byte EditSetting(');
const editEnd = settingManager.indexOf('\n\t\t}', editStart);
const edit = settingManager.slice(editStart, editEnd);
ok(edit.includes('UPDATE tblserversettinginfo SET fdValue') &&
   edit.includes('fdOnlyServerSetting') &&
   !edit.includes('ServerSettingHolder') && !edit.includes('ServerSettingChange'),
   'ServerSettingManager edit writes DB rows but does not refresh local holder or send changed ACK');

const reloadStart = form.indexOf('private void btnReloadtblServerSettingInfo_Click');
const reloadEnd = form.indexOf('\n\t\tprivate void btnCapsuleMachineManager_Click', reloadStart);
const reload = form.slice(reloadStart, reloadEnd);
ok(reload.includes('ServerStatus.LBServerActor.Tell(new ReloadSetting') &&
   reload.includes('ServerStatus.ToAllRoomServer(new ReloadSetting') &&
   !reload.includes('ServerSettingHolder.LoadServerSettingInfo'),
   'Reload tblServerSettingInfo UI button requests reload from LB/Room services, not the local AgentServer holder');

ok(sqlDiagnostic.includes("SELECT") &&
   sqlDiagnostic.includes("FROM tblserversettinginfo") &&
   sqlDiagnostic.includes("LOWER(REPLACE(fdKey, ' ', '')) = 'clientscheduleopen_test'"),
   'operator diagnostic queries the exact normalized setting key');
ok(sqlDiagnostic.includes("fdValue") && sqlDiagnostic.includes("fdOnlyServerSetting") &&
   sqlDiagnostic.includes("'CLIENT_VISIBLE_IN_RAW193'") &&
   sqlDiagnostic.includes("'SERVER_ONLY_NOT_IN_RAW193'"),
   'operator diagnostic displays value, visibility and raw193 inclusion state');
ok(!/^\s*(?:INSERT\s+INTO|UPDATE\s+[A-Za-z_]|DELETE\s+FROM|ALTER\s+(?:TABLE|DATABASE)|DROP\s+(?:TABLE|DATABASE)|TRUNCATE\s+TABLE)\b/im.test(sqlDiagnostic),
   'operator SQL diagnostic contains no data or schema mutation statements');

console.log('PASS: ' + checks.length + ' R188607 ServerSetting raw193/raw1201 assertions.');
for (const check of checks) console.log(' - ' + check);
console.log('INFO: source-level acceptance only; no DB row value or live Client setting was assumed.');
