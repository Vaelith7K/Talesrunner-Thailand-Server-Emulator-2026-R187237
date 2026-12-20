// Static acceptance checks for R188607 user-point persistence and MyPoint mapping.
'use strict';
const fs = require('fs');
function read(path) { return fs.readFileSync(path, 'utf8'); }
function ok(value, message) { if (!value) throw new Error(message); }

const migration = read('database/migrations/20261220_01_r188607_user_point_balance.sql');
const repository = read('AgentServer/AgentServer.Database/R188607UserPointRepository.cs');
const project = read('AgentServer/AgentServer.csproj');
const pointAck = read('AgentServer/AgentServer.Packet.Send/GetUserPoint.cs');
const opcodeTable = read('AgentServer/AgentServer.Structuring.Opcode/R188607OpcodeTable.cs');

ok(migration.includes('CREATE TABLE IF NOT EXISTS `R188607_UserPointBalance`'),
   'R188607-owned user point table exists');
for (const column of ['fdUserNum', 'fdPointType', 'fdTotalPoint', 'fdCurrentPoint', 'fdCreatedAt', 'fdUpdatedAt']) {
  ok(migration.includes('`'+column+'`'), 'migration column '+column);
}
ok(migration.includes('PRIMARY KEY (`fdUserNum`, `fdPointType`)'),
   'one point state per user and point type');
ok(!/usp_|exchangeSystem_Exchange/i.test(migration),
   'migration does not depend on legacy stored procedures');

ok(repository.includes('ClientMyPointTypeA = 0x4B1'), 'client MyPoint type 0x4B1');
ok(repository.includes('ClientMyPointTypeB = 0x4B2'), 'client MyPoint type 0x4B2');
ok(repository.includes('fdTotalPoint') && repository.includes('fdCurrentPoint'),
   'repository persists the two client point values');
ok(repository.includes('GetClientMyPointTotal'), 'repository exposes client MyPoint sum');
ok(repository.includes('unchecked(total + db.GetInt("fdCurrentPoint"))'),
   'MyPoint total follows 32-bit client addition of currentpoint values');
ok(project.includes('AgentServer.Database\\R188607UserPointRepository.cs'),
   'repository is included in AgentServer project');

ok(pointAck.includes('eServer_USERPOINT_VER2_ACK'), 'server point ACK serializer');
ok(pointAck.includes('ns.Write(type);') &&
   pointAck.includes('ns.Write(totlapoint);') &&
   pointAck.includes('ns.Write(currentpoint);'),
   'ACK field order is type/totalpoint/currentpoint');
ok(opcodeTable.includes('new Entry("eServer_USERPOINT_VER2_ACK", 364, 1010)'),
   'R188607 ACK logical/raw mapping');
ok(opcodeTable.includes('new Entry("eServer_USERPOINT_VER2_REQ", 1127, 1924)'),
   'R188607 request logical/raw mapping');

console.log('R188607 user-point balance acceptance checks passed.');
