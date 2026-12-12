#!/usr/bin/env node
'use strict';

// Source-contract regression for R188607 Agent StatSystem outer request routing.
// This checks source wiring and manifest direction only; it does not compile C#,
// execute MariaDB operations, or prove the Client accepts ACK bodies.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

const connection = read('AgentServer/AgentServer.Network.Connection/ClientConnection.cs');
const handle = read('AgentServer/AgentServer.Packet/StatSystemHandle.cs');
const ack = read('AgentServer/AgentServer.Packet.Send/StatSystemMyInfoAck.cs');
const table = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');
const opcodes = read('AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs');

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

check('myinfo-request-is-routed',
  connection.includes('case Opcodes.eServer_STAT_SYSTEM_MYINFO_REQ:') &&
  connection.includes('StatSystemSp.SendMyInfo(this, b);'),
  'MyInfo request reaches the existing snapshot response path');

check('savepage-request-is-routed',
  connection.includes('case Opcodes.eServer_STAT_SYSTEM_SAVE_PAGE_REQ:') &&
  connection.includes('StatSystemHandle.HandleSavePage(this, packetReader, b);'),
  'SavePage request reaches its parser and persistence handler');

check('setpagenum-request-is-routed',
  connection.includes('case Opcodes.eServer_STAT_SYSTEM_SET_PAGENUM_REQ:') &&
  connection.includes('StatSystemHandle.HandleSetPageNum(this, packetReader, b);'),
  'SetPageNum request reaches its parser and persistence handler');

check('savetitle-request-is-routed',
  connection.includes('case Opcodes.eServer_STAT_SYSTEM_SAVE_TITLE_REQ:') &&
  connection.includes('StatSystemHandle.HandleSaveTitle(this, packetReader, b);'),
  'SaveTitle request reaches its parser and persistence handler');

check('savepage-parser-validates-r188607-repeated-page',
  handle.includes('count * 8 + 9') &&
  handle.includes('int repeatedPage = reader.ReadLEInt32();') &&
  handle.includes('if (repeatedPage != page)'),
  'SavePage consumes and validates the repeated page field');

check('ack-serializers-use-logical-opcodes',
  ack.includes('ns.Write((ushort)Opcodes.eServer_STAT_SYSTEM_MYINFO_ACK)') &&
  ack.includes('ns.WriteOP(Opcodes.eServer_STAT_SYSTEM_SAVE_PAGE_ACK)') &&
  ack.includes('ns.WriteOP(Opcodes.eServer_STAT_SYSTEM_SET_PAGENUM_ACK)') &&
  ack.includes('ns.WriteOP(Opcodes.eServer_STAT_SYSTEM_SAVE_TITLE_ACK)'),
  'ACK packet classes emit the server logical opcode before boundary translation');

check('normal-send-path-applies-tx-resolver',
  connection.includes('EncryptPacket(packet.ToArray())') &&
  connection.includes('Profile.Tx.Resolve(logicalOp, out txMappingApplied)') &&
  connection.includes('EncryptPacket(payload, false)'),
  'SendAsync uses TX resolver while SendAsyncRaw is explicitly untranslated');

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
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp('new Entry\\("' + escaped + '",\\s*' + raw + ',\\s*' + logical + '\\)');
  check('manifest-' + name.toLowerCase(),
    pattern.test(table) &&
    opcodes.includes(name + ' = ' + logical),
    'R188607 wire/logical pair ' + raw + ' -> ' + logical);
}

check('failure-ack-remains-logical-for-tx-boundary',
  handle.includes('new LobbyEmptyAck((ushort)Opcodes.eServer_STAT_SYSTEM_SAVE_PAGE_ACK, last, 1)') &&
  handle.includes('new LobbyEmptyAck((ushort)Opcodes.eServer_STAT_SYSTEM_SET_PAGENUM_ACK, last, 1)') &&
  handle.includes('new LobbyEmptyAck((ushort)Opcodes.eServer_STAT_SYSTEM_SAVE_TITLE_ACK, last, 1)'),
  'failure ACKs also use logical opcodes and ordinary SendAsync translation');

process.stdout.write('RESULT ' + (failed ? 'FAIL' : 'PASS') + ' ' + passed + '/' + (passed + failed) + ' checks\n');
process.exitCode = failed ? 1 : 0;
