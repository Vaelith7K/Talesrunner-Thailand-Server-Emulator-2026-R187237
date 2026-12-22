'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const source = fs.readFileSync(path.join(root, 'AgentServer/AgentServer.Packet/ShopHandle.cs'), 'utf8');
const start = source.indexOf('private static bool TryCompleteCharacterBuyAfterDuplicate');
const end = source.indexOf('public static void shopGetGiftAcceptWaitList', start);
assert.ok(start >= 0 && end > start, 'character purchase repair method must exist');
const method = source.slice(start, end);

assert.match(method, /BeginTransaction\(\)/, 'repair must open a DB transaction');
assert.match(method, /SELECT COUNT\(\*\).*mySqlConnection, transaction/s, 'ownership check must use the transaction');
assert.match(method, /INSERT INTO tblAvatarUserCharacter[\s\S]*?mySqlConnection, transaction/, 'character grant must use the transaction');
assert.match(method, /INSERT IGNORE INTO tblAvatarCharacterSetting[\s\S]*?mySqlConnection, transaction/, 'character setting row must use the transaction');
assert.match(method, /INSERT IGNORE INTO EssenAvatarItemCPKRef[\s\S]*?mySqlConnection, transaction/, 'CPK reference must use the transaction');
assert.match(method, /transaction\.Commit\(\)[\s\S]*?return true;/, 'repair may report success only after commit');
assert.match(method, /catch\s*\{\s*transaction\.Rollback\(\);\s*throw;/, 'any failed repair step must roll back');
console.log('Shop character repair transaction checks passed: 8/8');
