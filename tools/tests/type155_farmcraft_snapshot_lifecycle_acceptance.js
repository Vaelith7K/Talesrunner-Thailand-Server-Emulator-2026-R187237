'use strict';

// Regression guard for the FarmCraft ItemKind map consumed by the R188607 Type155 +0x138 predicate.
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

function count(source, needle) {
  return source.split(needle).length - 1;
}

const farmHandle = read('RoomServer/RoomServer.Packet/FarmHandle.cs');
const farmRoomHandle = read('RoomServer/RoomServer.Packet/FarmRoomHandle.cs');
const farmCraftSerializer = read('RoomServer/RoomServer.Packet.Send/GetCurrentMapFarmCraftItem.cs');

const farmEntryLoad = 'FarmRoomHandle.GetCurrentMapFarmCraftItemInfo(FarmUniqueNum, -1, out var farmcraftmapitem);';
const farmEntrySend = 'User.SendAsync(new GetCurrentMapFarmCraftItem(farmcraftmapitem, last));';
assert(count(farmHandle, farmEntryLoad) === 4,
  'all four private/public Farm enter paths load the current FarmCraft ItemKind snapshot');
assert(count(farmHandle, farmEntrySend) === 4,
  'all four private/public Farm enter paths send the populated snapshot');
assert(!farmHandle.includes('new GetCurrentMapFarmCraftItem(new List<FarmCraftMapItem>(), last)'),
  'Farm enter no longer clears the Client FarmCraft map by sending a canned empty snapshot');

const changeTypeStart = farmRoomHandle.indexOf('public static void Handle_ChangeFarmMapTypeBySlot_New');
const changeTypeEnd = farmRoomHandle.indexOf('private static bool SaveUserFarmSlotInfo', changeTypeStart);
const changeType = farmRoomHandle.slice(changeTypeStart, changeTypeEnd);
assert(changeTypeStart >= 0 && changeType.includes('GetCurrentMapFarmCraftItemInfo(room.FarmIndex, -1, out var farmcraftmapitem)') &&
  changeType.includes('new GetCurrentMapFarmCraftItem(farmcraftmapitem, last)'),
  'changing the Farm map type continues to send the complete current FarmCraft snapshot');

const modifyStart = farmRoomHandle.indexOf('public static void Handle_FarmCraft_ModifyFarmMapInfo');
const modifyEnd = farmRoomHandle.indexOf('public static void Handle_ReloadMapInfo', modifyStart);
const modify = farmRoomHandle.slice(modifyStart, modifyEnd);
const saveAt = modify.indexOf('if (!FarmCraft_ModifyFarmMapInfo(User.UserNum, room, text, text2, num, num2, array))');
const refreshAt = modify.indexOf('GetCurrentMapFarmCraftItemInfo(room.FarmIndex, -1, out var updatedFarmCraftItems);');
const snapshotBroadcastAt = modify.indexOf('item2.SendAsync(new GetCurrentMapFarmCraftItem(updatedFarmCraftItems, last));');
assert(modifyStart >= 0 && saveAt >= 0 && refreshAt > saveAt && snapshotBroadcastAt > refreshAt,
  'a successful FarmCraft map save reloads and sends the updated ItemKind snapshot');
assert(modify.slice(refreshAt).includes('foreach (Account item2 in room.PlayerList())'),
  'the post-save snapshot is sent to every client currently in the Farm room');

const opWrite = farmCraftSerializer.indexOf('ns.WriteOP(RoomOpcodes.eServer_FARM_CRAFT_PROTOCOL)');
const subOpcode = farmCraftSerializer.indexOf('ns.Write(0);', opWrite);
const resultCode = farmCraftSerializer.indexOf('ns.Write(0);', subOpcode + 1);
const rowCount = farmCraftSerializer.indexOf('ns.Write(farmcraftmapitem.Count);', resultCode);
const itemKind = farmCraftSerializer.indexOf('ns.Write(item.ItemKind);', rowCount);
const totalCount = farmCraftSerializer.indexOf('ns.Write(item.TotalCount);', itemKind);
const usedCount = farmCraftSerializer.indexOf('ns.Write(item.UsedCount);', totalCount);
assert(opWrite >= 0 && subOpcode > opWrite && resultCode > subOpcode && rowCount > resultCode &&
  itemKind > rowCount && totalCount > itemKind && usedCount > totalCount,
  'FarmCraft full snapshot retains the existing protocol body: sub-op 0, result, count, ItemKind/TotalCount/UsedCount rows');

if (process.exitCode) process.exit(process.exitCode);
console.log('PASS: Type155 FarmCraft ItemKind snapshot lifecycle checks');
