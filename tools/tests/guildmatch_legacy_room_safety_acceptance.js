'use strict';

// Static regression checks for room-lifecycle safety in legacy GuildMatch search handlers.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'RoomServer/RoomServer.Packet/GuildMatchHandle.cs'), 'utf8');

function section(name, nextName) {
  const start = source.indexOf('public static void ' + name);
  const end = nextName ? source.indexOf('public static void ' + nextName, start + 1) : source.length;
  if (start < 0) throw new Error('Missing handler: ' + name);
  return source.slice(start, end < 0 ? source.length : end);
}

function assert(condition, message) {
  if (!condition) {
    console.error('FAIL: ' + message);
    process.exitCode = 1;
  }
}

const pick = section('Handle_PickGuildForMatch', 'Handle_CancelLookingForGuildMatch');
const cancel = section('Handle_CancelLookingForGuildMatch', 'Handle_ChooseGuildForMatch');

assert(/if\\s*\\(room\\s*==\\s*null\\)\\s*\\{\\s*return;\\s*\\}/.test(pick),
  'pick handler returns if the player room disappeared before search accounting');
assert(/if\\s*\\(room\\s*==\\s*null\\)\\s*\\{\\s*return;\\s*\\}/.test(cancel),
  'cancel handler returns if the player room disappeared before state mutation');
assert(pick.indexOf('if (room == null)') < pick.indexOf('Interlocked.Increment(ref room.RandomSearchTime)'),
  'pick handler checks room before dereferencing RandomSearchTime');
assert(cancel.indexOf('if (room == null)') < cancel.indexOf('room.IsSearchGuildMatch = false'),
  'cancel handler checks room before changing search state');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: legacy GuildMatch room-lifecycle safety checks');
