'use strict';

// Guards the R188607 ItemDescEx loader used as source data for the Type155 descriptor graph.
// This validates source wiring only; it does not evaluate ownership or replace a Windows build.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function assert(condition, message) {
  if (!condition) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

const holder = read('AgentServer/AgentServer.Holders/ItemHolder.cs');
const itemData = read('AgentServer/TRCommon/ItemDataFromDatabase.cs');

const relationFields = [
  'm_iItemDescNum',
  'm_iVirtualItemDescNum',
  'm_iSupplyItemDescNum',
  'm_bHasExpireTime',
  'm_iExpireMinute',
  'm_iCount'
];
const relationStart = holder.indexOf('public sealed class ItemDescExRelationData');
const relationEnd = holder.indexOf('public static class ItemHolder', relationStart);
const relationClass = holder.slice(relationStart, relationEnd);
assert(relationStart >= 0 && relationFields.every((field) => relationClass.includes(field)),
  'the raw six-column ItemDescEx row is represented without conflating virtual and supply IDs');

assert(holder.includes('ItemDescExRelationsByItemDescNum') &&
       holder.includes('ConcurrentDictionary<int, List<ItemDescExRelationData>>'),
  'ItemDescEx rows are grouped by fdNum while retaining a list of all rows for that key');

const sqlStart = holder.indexOf('"SELECT fdNum, fdVirtualItemDescNum, fdSupplyItemDescNum, fdHasExpireTime, fdExpireMinute, fdCount "');
const sqlEnd = holder.indexOf('command.ExecuteReader()', sqlStart);
const sql = holder.slice(sqlStart, sqlEnd);
assert(sqlStart >= 0 && sql.includes('FROM tblAvatarItemDescEx') &&
       sql.includes('ORDER BY fdNum, fdVirtualItemDescNum, fdSupplyItemDescNum'),
  'the loader reads the R188607 six-column ItemDescEx table in a deterministic row order');

assert(holder.includes('rows.Add(relation);') && holder.includes('rowCount++;'),
  'duplicate fdNum relations are preserved as separate rows instead of overwritten');
assert(holder.includes('ItemDescExRelationsLoaded = false;') &&
       holder.includes('ItemDescExRelationsLoaded = true;') &&
       holder.includes('ItemDescExRelationsByItemDescNum.Clear();'),
  'relation-load availability is explicit and stale/partial data is cleared on failure');

assert(holder.includes('m_bShowInShop = mySqlCommandHelper.GetBoolean("showshop");') &&
       holder.includes('m_bNotDeleteWhenExpired = mySqlCommandHelper.GetBoolean("notDeleteWhenExpired");') &&
       holder.includes('m_iPosition = mySqlCommandHelper.GetInt("position");'),
  'the base ItemDesc fields used by the Client predicate are already hydrated by the existing loader');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: R188607 Type155 ItemDescEx relation-loader source checks');
