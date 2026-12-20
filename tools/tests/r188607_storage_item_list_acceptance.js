const fs = require("fs");
const path = require("path");

const read = (p) => fs.readFileSync(path.join(__dirname, "..", "..", p), "utf8");
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const migration = read("database/migrations/20261220_02_r188607_user_storage_items.sql");
const dto = read("AgentServer/AgentServer.Structuring.User/R188607StorageItemRecord.cs");
const repository = read("AgentServer/AgentServer.Database/R188607StorageItemRepository.cs");
const ack = read("AgentServer/AgentServer.Packet.Send/StorageItemListAck.cs");
const capture = read("AgentServer/AgentServer.Packet/R188607StorageItemListHandle.cs");
const connection = read("AgentServer/AgentServer.Network.Connection/ClientConnection.cs");
const opcodes = read("AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs");
const project = read("AgentServer/AgentServer.csproj");

assert(migration.includes("R188607_UserStorageItem"), "missing R188607 storage item table");
assert(migration.includes("fdUniqueNumLow32") && migration.includes("INT UNSIGNED"), "missing low32 sell key");
assert(migration.includes("R188607_UserStorageItemAttr"), "missing storage item attribute table");
assert(migration.includes("fdAttrType") && migration.includes("fdAttrValue") && migration.includes("FLOAT"), "attribute wire types mismatch");
assert(!/userstoragekeepingitem|usp_storage_getUserDesc|userstorageitemattr/i.test(migration), "legacy storage schema dependency detected");

assert(dto.includes("long UniqueNum") && dto.includes("int ItemNum") && dto.includes("long DateTimeValue"), "storage record fields mismatch");
assert(dto.includes("uint Type") && dto.includes("float Value"), "storage attribute fields mismatch");

assert(repository.includes("GetItems(int userNum)"), "missing item-list query");
assert(repository.includes("TryGetByUniqueNumLow32"), "missing low32 ownership lookup");
assert(repository.includes("unchecked((uint)uniqueNum)"), "low32 derivation mismatch");
assert(repository.includes('GetUInt("fdAttrType")') && repository.includes('GetFloat("fdAttrValue")'), "attribute read types mismatch");
assert(!/userstoragekeepingitem|usp_storage_getUserDesc|userstorageitemattr/i.test(repository), "legacy storage repository dependency detected");

assert(ack.includes("Opcodes.eServer_STORAGE_ITEM_LIST_ACK"), "wrong ACK opcode");
assert(ack.includes("ns.Write(messageCode)") && ack.includes("ns.Write(status)") && ack.includes("ns.Write(safeItems.Count)"), "ACK header order mismatch");
assert(ack.includes("ns.Write(item.UniqueNum)") && ack.includes("ns.Write(item.ItemNum)") && ack.includes("ns.Write(item.DateTimeValue)"), "ACK item field order mismatch");
assert(ack.includes("ns.Write(attributes.Count)") && ack.includes("ns.Write(attribute.Type)") && ack.includes("ns.Write(attribute.Value)"), "ACK attribute field order mismatch");

assert(capture.includes("OuterWireOpcode = 962"), "request raw opcode mismatch");
assert(capture.includes("ExpectedBodyBytes = 4"), "request body length mismatch");
assert(capture.includes("ReadUInt32LE(packet, 2)"), "request mode offset mismatch");
assert(!capture.includes("new StorageItemListAck"), "capture handler must not fabricate ACK");

assert(connection.includes("wire == 962") && connection.includes("R188607StorageItemListHandle.HandleProtocol"), "raw request interception missing");
assert(opcodes.includes('new Entry("eServer_STORAGE_ITEM_LIST_REQ", 962, 988)'), "request raw/logical mapping mismatch");
assert(opcodes.includes('new Entry("eServer_STORAGE_ITEM_LIST_ACK", 993, 732)'), "ACK raw/logical mapping mismatch");

for (const file of [
  "AgentServer.Database\\R188607StorageItemRepository.cs",
  "AgentServer.Packet.Send\\StorageItemListAck.cs",
  "AgentServer.Packet\\R188607StorageItemListHandle.cs",
  "AgentServer.Structuring.User\\R188607StorageItemRecord.cs"
]) {
  assert(project.includes(file), "project compile include missing: " + file);
}

console.log("R188607 storage item list acceptance checks passed.");
