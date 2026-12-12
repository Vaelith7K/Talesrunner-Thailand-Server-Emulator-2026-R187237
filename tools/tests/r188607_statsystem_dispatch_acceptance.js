#!/usr/bin/env node
'use strict';

// Source-contract regression for the existing R188607 StatSystem fallback route.
// This intentionally guards PackedAckMap dispatch rather than adding direct switch
// cases that would bypass its post-save profile/avatar refresh behavior.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const packed = read('AgentServer/AgentServer.Packet/PackedAckMap.cs');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const requestAudit = read('reports/R188607/StatSystem_SavePage_Request_Audit.md');

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) {
    passed++;
    process.stdout.write('PASS ' + name + ' ' + detail + '\n');
  } else {
    failed++;
    process.stderr.write('FAIL ' + name + ' ' + detail + '\n');
  }
}

check('default-dispatch-enters-packed-ack-map',
  connection.includes('PackedAckMap.TrySendEmptyAck(this, num, packetReader, b)'),
  'unhandled logical opcodes reach PackedAckMap after the RX resolver');

check('stat-system-is-not-directly-routed-around-fallback',
  !/case Opcodes\.eServer_STAT_SYSTEM_(?:MYINFO|SAVE_PAGE|SET_PAGENUM|SAVE_TITLE)_REQ:/.test(connection),
  'no direct switch cases bypass the established PackedAckMap path');

check('myinfo-request-uses-existing-snapshot-path',
  packed.includes('opcode == (ushort)Opcodes.eServer_STAT_SYSTEM_MYINFO_REQ') &&
  packed.includes('StatSystemSp.SendMyInfo(client, last)'),
  'MyInfo request reaches StatSystemSp.SendMyInfo');

check('set-page-request-preserves-refresh-side-effects',
  packed.includes('opcode == (ushort)Opcodes.eServer_STAT_SYSTEM_SET_PAGENUM_REQ') &&
  packed.includes('StatSystemSp.SetActivePage(client.CurrentAccount, page)') &&
  packed.includes('new StatSystemSetPageNumAck(page, last)') &&
  packed.includes('new eServer_GET_USER_CHARACTER_ATTR_ACK(client.CurrentAccount, last)') &&
  packed.includes('new GET_AVATAR_ACK(client.CurrentAccount, false, last)') &&
  packed.includes('RefreshProfileAfterStatWindowClose'),
  'SetPageNum persists and sends StatSystem, character-attribute, and avatar refreshes');

check('save-page-request-uses-existing-persistence-and-refresh-path',
  packed.includes('opcode == (ushort)Opcodes.eServer_STAT_SYSTEM_SAVE_PAGE_REQ') &&
  packed.includes('StatSystemSp.SavePage(client.CurrentAccount, page, desired, claimedRemain)') &&
  packed.includes('new StatSystemSavePageAck(page, saved, selected, last)') &&
  packed.includes('new eServer_GET_USER_CHARACTER_ATTR_ACK(client.CurrentAccount, last)') &&
  packed.includes('new GET_AVATAR_ACK(client.CurrentAccount, false, last)'),
  'SavePage persists then refreshes the active character attributes and avatar');

check('save-title-request-uses-existing-db-and-ack-path',
  packed.includes('opcode == (ushort)Opcodes.eServer_STAT_SYSTEM_SAVE_TITLE_REQ') &&
  packed.includes('usp_StatSystem_SetPageTitle') &&
  packed.includes('new StatSystemSaveTitleAck(page, title, last)'),
  'SaveTitle retains the existing stored-procedure and ACK path');

check('r188607-savepage-client-request-has-repeated-page',
  requestAudit.includes('Repeated page number:') &&
  requestAudit.includes('The caller proves the final field is the same page argument'),
  'client disassembly audit documents the trailing repeated page field');

check('current-packed-savepage-parser-does-not-yet-validate-repeated-page',
  packed.includes('int selected = reader.ReadLEInt32();') &&
  !/selected\s*!=\s*page|page\s*!=\s*selected/.test(packed),
  'known follow-up: current fallback parser treats repeated page as selected and does not compare it');

const expectedMappings = [
  ['eServer_STAT_SYSTEM_MYINFO_REQ', 67, 186],
  ['eServer_STAT_SYSTEM_MYINFO_ACK', 250, 1490],
  ['eServer_STAT_SYSTEM_SAVE_PAGE_REQ', 1470, 90],
  ['eServer_STAT_SYSTEM_SAVE_PAGE_ACK', 1177, 1541],
  ['eServer_STAT_SYSTEM_SET_PAGENUM_REQ', 661, 81],
  ['eServer_STAT_SYSTEM_SET_PAGENUM_ACK', 774, 707],
  ['eServer_STAT_SYSTEM_SAVE_TITLE_REQ', 1130, 479],
  ['eServer_STAT_SYSTEM_SAVE_TITLE_ACK', 954, 742]
];
for (const [name, raw, logical] of expectedMappings) {
  const pattern = new RegExp('new Entry\\("' + name + '",\\s*' + raw + ',\\s*' + logical + '\\)');
  check('manifest-' + name.toLowerCase(),
    pattern.test(table) && opcodes.includes(name + ' = ' + logical),
    'R188607 wire/logical pair ' + raw + ' -> ' + logical);
}

process.stdout.write('RESULT ' + (failed ? 'FAIL' : 'PASS') + ' ' + passed + '/' + (passed + failed) + ' checks\n');
process.exitCode = failed ? 1 : 0;
