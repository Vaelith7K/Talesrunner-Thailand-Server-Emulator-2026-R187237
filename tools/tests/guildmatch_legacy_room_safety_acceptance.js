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

const searchStart = section('Handle_LookingForGuildMatch', 'Handle_PickGuildForMatch');
const pick = section('Handle_PickGuildForMatch', 'Handle_CancelLookingForGuildMatch');
const cancel = section('Handle_CancelLookingForGuildMatch', 'Handle_ChooseGuildForMatch');

assert(searchStart.includes('room == null || room.RoomKindID != 79'),
  'search-start is accepted only from a GuildMatch waiting lobby');
assert(pick.includes('room == null || room.RoomKindID != 79') && pick.includes('return;'),
  'pick handler returns if the room disappeared or is no longer a GuildMatch waiting lobby');
assert(cancel.includes('room == null || room.RoomKindID != 79') && cancel.includes('return;'),
  'cancel handler returns if the room disappeared or is no longer a GuildMatch waiting lobby');
assert(pick.indexOf('room == null || room.RoomKindID != 79') < pick.indexOf('Interlocked.Increment(ref room.RandomSearchTime)'),
  'pick handler checks waiting-room kind before dereferencing RandomSearchTime');
assert(cancel.indexOf('room == null || room.RoomKindID != 79') < cancel.indexOf('room.IsSearchGuildMatch = false'),
  'cancel handler checks waiting-room kind before changing search state');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: legacy GuildMatch room-lifecycle safety checks');
