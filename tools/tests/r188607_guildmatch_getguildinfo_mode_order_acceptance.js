'use strict';

// Static source-contract checks for the R188607 Client's raw1378 -> raw561/QWORD(4)
// ordering and the bounded deferred GetGuildInfo response path.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const account = read('AgentServer/AgentServer.Structuring/Account.cs');
const core = read('AgentServer/AgentServer.Packet/GuildMatchR187237Handle.cs');
const adapter = read('AgentServer/AgentServer.Packet/GuildMatchR188607Handle.cs');

function check(ok, message) {
  if (!ok) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

const getGuild = core.slice(
  core.indexOf('internal static void Handle_GetGuildInfoRequestCore'),
  core.indexOf('// R187237 outer Match Action')
);
const protocol = adapter.slice(
  adapter.indexOf('public static void HandleProtocol'),
  adapter.indexOf('private static bool IsR188607')
);
const leaveReset = account.slice(
  account.indexOf('public void LeaveRoomReset()'),
  account.indexOf('InGame = false;', account.indexOf('public void LeaveRoomReset()'))
);

check(account.includes('Queue<byte> PendingGuildMatchGetGuildInfoSequences'),
  'Account owns a per-session queue of deferred GetGuildInfo request sequence bytes');
check(leaveReset.includes('PendingGuildMatchGetGuildInfoSequences.Clear()'),
  'room/session reset clears deferred GetGuildInfo requests');
check(getGuild.includes('account.GuildNum <= 0') &&
      getGuild.includes('string.Equals(profileName, "R188607"') &&
      getGuild.includes('PendingGuildMatchGetGuildInfoSequences.Count < 4') &&
      getGuild.includes('PendingGuildMatchGetGuildInfoSequences.Enqueue(last)'),
  'only valid guild accounts defer R188607 mode-missing requests, with queue bound 4');
check(protocol.includes('bodyBytes == 8') &&
      protocol.includes('ReadUInt64LE(packet, 2) == 4UL') &&
      protocol.includes('account.GuildMatchType = 4') &&
      protocol.includes('++account.GuildMatchProtocolRevision'),
  'raw561 exact 8-byte LE64 value 4 caches the R188607 GuildMatch mode');
check(protocol.includes('PendingGuildMatchGetGuildInfoSequences.Dequeue()') &&
      protocol.includes('Handle_GetGuildInfoRequestCore(client, new byte[3], pendingLast, 1378, 1447, "R188607")'),
  'mode selector drains pending requests and replays an empty-body raw1378 using its original sequence');
check(protocol.includes('lock (account.GuildMatchWaitingRoomLock)') &&
      protocol.indexOf('lock (account.GuildMatchWaitingRoomLock)') < protocol.indexOf('account.GuildMatchType = 4') &&
      protocol.indexOf('account.GuildMatchType = 4') < protocol.indexOf('PendingGuildMatchGetGuildInfoSequences.Dequeue()'),
  'mode cache publication and queue drain occur under the same lock');
check(getGuild.includes('modeBecameReady') &&
      getGuild.includes('matchType = account.GuildMatchType') &&
      getGuild.includes('Handle_GetGuildInfoRequestCore(client, packet, last, requestWire, ackWire, profileName)'),
  'core rechecks mode under the queue lock and retries immediately if mode became ready before enqueue');
check(protocol.includes('bodyBytes == 10') &&
      protocol.includes('R188607_GUILDMATCH_WORD2_QWORD2_WITHHELD') &&
      protocol.includes('bodyBytes == 11') &&
      protocol.includes('R188607_GUILDMATCH_WORD2_TAIL9_WITHHELD'),
  'two unrelated WORD2 request shapes remain explicitly withheld without invented ACKs');
check(getGuild.includes('if (string.Equals(profileName, "R188607"') &&
      getGuild.indexOf('if (string.Equals(profileName, "R188607"') > getGuild.indexOf('account.GuildNum <= 0'),
  'R187237 continues to reject missing mode; R188607 deferral does not bypass no-guild gate');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: R188607 GuildMatch GetGuildInfo mode-order source-contract checks');
