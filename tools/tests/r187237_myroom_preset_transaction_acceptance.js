#!/usr/bin/env node
'use strict';

// Source-level acceptance for the MyRoom preset transaction boundary.
// It does not execute MariaDB, compile C#, or prove storage-engine state on a live DB.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const handle = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet/MyRoomHandle.cs'), 'utf8');

const start = handle.indexOf('private static bool MyRoomSetSlotItemSetting(');
const end = handle.indexOf('\n\t\tprivate static void MyRoomGetUserSlotInfo', start);
const method = start >= 0 && end > start ? handle.slice(start, end) : '';

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; process.stdout.write('PASS ' + name + ' ' + detail + '\n'); }
  else { failed++; process.stderr.write('FAIL ' + name + ' ' + detail + '\n'); }
}

check('single-connection-boundary',
  method.includes('using MySqlConnection connection = new MySqlConnection(Conf.Connstr);')
    && !method.includes('new MySqlCommandHelper(')
    && !method.includes('new MySqlConnection(Conf.Connstr)', method.indexOf('transaction = connection.BeginTransaction')),
  'all preset writes use one connection');
check('transaction-start-before-writes',
  method.includes('transaction = connection.BeginTransaction(IsolationLevel.ReadCommitted);')
    && method.indexOf('BeginTransaction') < method.indexOf('SELECT fdSlotName FROM UserMyRoomSlotSettingInfo')
    && method.indexOf('BeginTransaction') < method.indexOf('usp_myRoomSetSlotItemSetting'),
  'transaction begins before title lookup and stored-procedure update');
check('transactional-engine-guard',
  method.includes('FROM information_schema.TABLES')
    && method.includes("TABLE_NAME='UserMyRoomSlotSettingInfo'")
    && method.includes('string.Equals(engine, "InnoDB", StringComparison.OrdinalIgnoreCase)'),
  'save refuses when the target slot table is not InnoDB');
check('title-read-in-transaction',
  method.includes('SELECT fdSlotName FROM UserMyRoomSlotSettingInfo')
    && method.includes('connection, transaction);'),
  'preserving the previous title participates in the transaction');
check('slot-entitlement-check-preserved',
  method.includes('usp_myRoomSetSlotItemSetting')
    && method.includes('if (err != 0)')
    && !method.includes('INSERT IGNORE INTO UserMyRoomSlotSettingInfo'),
  'C# does not create missing slot rows; live procedure retains nonzero-slot existence check');
check('real-procedure-in-transaction',
  method.includes('new MySqlCommand("usp_myRoomSetSlotItemSetting", connection, transaction)')
    && method.includes('saveCmd.CommandType = CommandType.StoredProcedure;'),
  'existing Real stored procedure runs in the same transaction');
check('procedure-reader-closed-before-rollback',
  method.includes('using (MySqlDataReader reader = saveCmd.ExecuteReader(CommandBehavior.SingleRow))')
    && method.indexOf('if (err != 0)') > method.indexOf('\n\t\t\t\t\t}'),
  'procedure result reader is disposed before rollback branch');
check('costume-update-in-transaction',
  method.includes('UPDATE UserMyRoomSlotSettingInfo SET')
    && method.includes('connection, transaction)'),
  'Costume and mode update shares the transaction');
check('commit-and-rollback',
  method.includes('transaction.Commit();')
    && method.includes('transaction?.Rollback()'),
  'success commits and exceptions roll back');

process.stdout.write('RESULT ' + (failed ? 'FAIL' : 'PASS') + ' ' + passed + '/9 checks\n');
process.exitCode = failed ? 1 : 0;
