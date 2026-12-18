const fs = require("fs");
const assert = require("assert");

const itemHandle = fs.readFileSync("AgentServer/AgentServer.Packet/ItemHandle.cs", "utf8");
const repository = fs.readFileSync("AgentServer/AgentServer.Database/CharacterAvatarItemRepository.cs", "utf8");
const project = fs.readFileSync("AgentServer/AgentServer.csproj", "utf8");

assert(itemHandle.includes("CharacterAvatarItemRepository.LoadCharacterAvatarItems(User.UserNum, charid, position)"),
  "inventory packet handler delegates to the shared read-only repository");
assert(!itemHandle.includes('new MySqlCommandHelper("usp_getCharacterAvatarItem")'),
  "inventory stored procedure is not duplicated in ItemHandle");
assert(repository.includes('new MySqlCommandHelper("usp_getCharacterAvatarItem")'),
  "repository owns the existing stored-procedure read");
for (const parameter of ['"usernum"', '"pcharacter"', '"position"']) {
  assert(repository.includes('AddParamInt(' + parameter), "repository preserves parameter " + parameter);
}
for (const field of ["itemdescnum", "character", "position", "kind", "count", "exp", "using", "gotDateTime", "expireTime"]) {
  assert(repository.includes('"' + field + '"'), "repository preserves result field " + field);
}
assert(repository.includes("m_bHasExpireTime = false") && repository.includes("m_bHasExpireTime = true"),
  "nullable expiry semantics remain explicit");
assert(itemHandle.includes("GetOwnedCharacterIds(User.UserNum)") &&
       itemHandle.includes("item.Value.Split()") &&
       itemHandle.includes("new GET_AVATAR_ITEMS_ACK"),
  "ownership filtering, paging, and packet serialization stay in the existing handler");
assert(project.includes('Compile Include="AgentServer.Database\\CharacterAvatarItemRepository.cs"'),
  "new repository is compiled by AgentServer.csproj");
console.log("PASS Type155 shared Avatar inventory repository source acceptance");
