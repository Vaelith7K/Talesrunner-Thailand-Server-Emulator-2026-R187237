#!/usr/bin/env node
// Task 14.8-C — build a mutated copy of the two equip source files so the silence checker can be shown to bite.
//
// Nothing here touches the real tree: the two files are copied into <out-dir> under the same relative paths
// and only the copy is edited. tools/run_task14_8_c_acceptance.sh feeds the copy back into
// tools/check_equip_refusal_silence.js --tree=<out-dir> and demands a failure.
//
// M1 re-adds the exact arm this increment deleted - the 14.8-B answer to a refused equip, with the inverted
//    isOn that made the client retransmit without bound.
// M2 keeps the success arm but invents a non-zero result field for a refusal, which is the other way a
//    developer "fixes" a silent server: an invented response value, forbidden by Task 14 §2.
// M3 re-adds the inherited ChangedTalesBook branch that swallowed the first 58018 request of every session.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const out = path.resolve(process.argv[2]);
const mode = process.argv[3];
const rel = {
  handler: 'AgentServer/AgentServer.Packet/MyRoomHandle.cs',
  ack: 'AgentServer/AgentServer.Packet.Send/ITEM_ONOFF_ACK.cs',
};
for (const r of Object.values(rel)) {
  const dst = path.join(out, r);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(ROOT, r), dst);
}

const read = (r) => fs.readFileSync(path.join(out, r), 'utf8');
const wr = (r, s) => fs.writeFileSync(path.join(out, r), s);
const CRLF = (s) => s.split('\n').join('\r\n');

if (mode === 'M1') {
  const h = read(rel.handler);
  const anchor = '\t\t\t// Task 14.8-C: a refusal sends nothing back, which is what the inherited source did and the only';
  const arm = CRLF(`\t\t\telse if (ShopItemTable.getItemDataFromItemDescNum(itemnum, out var refusedItemData) && !User.isInRoom(out _))
			{
				User.Connection.SendAsync(new ITEM_ONOFF_ACK(itemnum, refusedItemData.m_iOnOffType, refusedItemData.m_iPosition, !bOnOff, last));
			}
`);
  if (!h.includes(anchor)) throw new Error('M1 anchor not found');
  wr(rel.handler, h.replace(anchor, arm + anchor));
} else if (mode === 'M2') {
  const a = read(rel.ack);
  if (!a.includes('ns.Write(0);')) throw new Error('M2 anchor not found');
  wr(rel.ack, a.replace('ns.Write(0);', 'ns.Write(isOn ? 0 : 2);'));
} else if (mode === 'M3') {
  const h = read(rel.handler);
  const anchor = '\t\t\tItemOnOff(Client.CurrentAccount, num, flag, last);';
  const guard = CRLF(`\t\t\tif (num == 58018 && !Client.CurrentAccount.ChangedTalesBook)
\t\t\t{
\t\t\t\tClient.CurrentAccount.ChangedTalesBook = true;
\t\t\t\treturn;
\t\t\t}
`);
  if (!h.includes(anchor)) throw new Error('M3 anchor not found');
  wr(rel.handler, h.replace(anchor, guard + anchor));
} else {
  console.error('usage: node tools/mutate_equip_refusal.js <out-dir> <M1|M2|M3>');
  process.exit(2);
}
console.log(`mutated copy ${mode} written under ${out}`);
