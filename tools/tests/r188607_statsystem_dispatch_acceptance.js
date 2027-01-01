#!/usr/bin/env node
'use strict';

// Source-contract regression for the live R188607 StatSystem SavePage path.
// This guards the actual dispatch order: ClientConnection -> PackedAckMap ->
// StatSystemHandle. It does not compile C#, execute MariaDB, or prove Client ACK parsing.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const packed = read('AgentServer/AgentServer.Packet/PackedAckMap.cs');
const handle = read('AgentServer/AgentServer.Packet/StatSystemHandle.cs');
const ack = read('AgentServer/AgentServer.Packet.Send/StatSystemMyInfoAck.cs');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');
const requestAudit = read('reports/R188607/StatSystem_SavePage_Request_Audit.md');
const savePageStart = packed.indexOf('if (opcode == (ushort)Opcodes.eServer_STAT_SYSTEM_SAVE_PAGE_REQ)');
const saveTitleStart = packed.indexOf('if (opcode == (ushort)Opcodes.eServer_STAT_SYSTEM_SAVE_TITLE_REQ)', savePageStart);
const savePageBlock = savePageStart < 0 || saveTitleStart < 0 ? '' : packed.slice(savePageStart, saveTitleStart);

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

check('receive-switch-keeps-catch-all-order',
  connection.includes('PackedAckMap.TrySendEmptyAck(this, num, packetReader, b)') &&
  connection.includes('LobbyUnhandledHandle.TryHandle(this, num, packetReader, b)'),
  'resolved logical opcode reaches PackedAckMap before LobbyUnhandledHandle');

check('savepage-is-delegated-to-r188607-aware-parser',
  savePageBlock.includes('StatSystemHandle.HandleSavePage(client, reader, last)') &&
  !savePageBlock.includes('reader.ReadLEInt32()'),
  'the first fallback no longer consumes SavePage with the legacy inline parser');

check('savepage-parser-validates-repeated-page',
  handle.includes('count * 8 + 9') &&
  handle.includes('int repeatedPage = reader.ReadLEInt32();') &&
  handle.includes('if (repeatedPage != page)'),
  'SavePage consumes the Client-proven repeated page field and validates equality');

check('savepage-success-preserves-refresh-side-effects',
  handle.includes('new StatSystemSavePageAck(page, snapshot, snapshot.LastSlot, last)') &&
  handle.includes('new eServer_GET_USER_CHARACTER_ATTR_ACK(client.CurrentAccount, last)') &&
  handle.includes('new GET_AVATAR_ACK(client.CurrentAccount, false, last)'),
  'success ACK is followed by the established character-attribute and avatar refreshes');

check('savepage-failure-uses-logical-failure-ack',
  handle.includes('new LobbyEmptyAck((ushort)Opcodes.eServer_STAT_SYSTEM_SAVE_PAGE_ACK, last, 1)'),
  'failure path emits the logical SavePage ACK for TX boundary translation');

check('save-title-is-delegated-to-transactional-handler',
  packed.includes('StatSystemHandle.HandleSaveTitle(client, reader, last)') &&
  !packed.includes('usp_StatSystem_SetPageTitle') &&
  handle.includes('StatSystemSp.SaveTitle(client.CurrentAccount, page, title)') &&
  handle.includes('reader.Remaining != titleLength + 1'),
  'SaveTitle uses exact R188607 framing and transactional persistence on the live first-stage path');

check('save-title-preserves-legacy-page-zero-and-db-atomicity',
  ack.includes('if (page < 0 || page > pageCount || page > 10)') &&
  ack.includes('conn.BeginTransaction()') &&
  ack.includes('tx.Commit()') &&
  ack.includes('account.StatSystemTitles[page - 1] = title'),
  'transactional SaveTitle still accepts legacy page 0 and updates in-memory title only after commit');

check('myinfo-and-setpage-fallbacks-remain',
  packed.includes('StatSystemSp.SendMyInfo(client, last)') &&
  packed.includes('StatSystemSp.SetActivePage(client.CurrentAccount, page)') &&
  packed.includes('new StatSystemSetPageNumAck(page, last)'),
  'MyInfo and SetPageNum remain on their existing first-stage paths');

check('client-request-audit-supports-repeated-page',
  requestAudit.includes('Repeated page number:') &&
  requestAudit.includes('The caller proves the final field is the same page argument'),
  'R188607 client disassembly report documents the repeated page serializer field');

check('ack-serializers-use-logical-opcodes',
  ack.includes('ns.Write((ushort)Opcodes.eServer_STAT_SYSTEM_MYINFO_ACK)') &&
  ack.includes('ns.WriteOP(Opcodes.eServer_STAT_SYSTEM_SAVE_PAGE_ACK)') &&
  ack.includes('ns.WriteOP(Opcodes.eServer_STAT_SYSTEM_SET_PAGENUM_ACK)') &&
  ack.includes('ns.WriteOP(Opcodes.eServer_STAT_SYSTEM_SAVE_TITLE_ACK)'),
  'ACK classes emit logical opcodes for the TX resolver');

check('normal-send-path-applies-tx-resolver',
  connection.includes('EncryptPacket(packet.ToArray())') &&
  connection.includes('Profile.Tx.Resolve(logicalOp, out txMappingApplied)') &&
  connection.includes('EncryptPacket(payload, false)'),
  'SendAsync uses TX translation; SendAsyncRaw explicitly bypasses it');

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
