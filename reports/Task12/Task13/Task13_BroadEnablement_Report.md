# Broad Enablement — all existing legacy systems enabled in the test configuration

Date: 2026-11-13 (Thailand). Owner task: "Enable ALL Existing Legacy Server Systems".
Client build under test: R187237. Tree: working copy on `master` at `abc7e2b`, changes uncommitted.

## 1. Systems enabled

**Opcode transport for every registered legacy system, not only Login/Lobby.** The shipped tree
translated 5 RX + 3 TX pairs (the owner's authorized activation set); everything else passed through
untranslated, so a request from Shop, Guild, Pet, Quest, Event, Fishing, ItemCube, Trading, Tower,
Divination and the rest could not reach its existing handler.

Enablement is a second, configuration-selected mapping table, not a rewrite of the authorization:

| layer | file | what changed |
| --- | --- | --- |
| mapping source | [AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs) | new: derives the largest pair set the shipped resolvers' own guard accepts, from `R187237OpcodeTable.All`; the 5+3 authorized pairs are inserted first so they can never be displaced |
| resolvers | [OpcodeRxResolver.cs:110](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs#L110), [OpcodeTxResolver.cs:111](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/OpcodeTxResolver.cs#L111) | `FromBroadTestManifest(bool)` added; `FromManifest` untouched, guard untouched |
| profile | [ProtocolProfile.cs:41](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs#L41) | 4-arg `Create`; the old 3-arg overload at [ProtocolProfile.cs:31](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/ProtocolProfile.cs#L31) still selects the authorized table, so every existing instrument call site is unchanged |
| switch | [Conf.cs:234](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Conf.cs#L234) | `EnableBroadSystemMappings`, shipped default `false` |
| config read | [Form1.cs:652](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L652) | reads the key, absent-key-means-false; [Form1.cs:656](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L656) wires the previously decorative `useLoginTrafficManager` key to its field |
| startup proof | [Form1.cs:680](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L680) | one log line stating mode + both table populations + the excluded-row counts |
| per connection | [ClientConnection.cs:98](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L98) | passes the flag; same line number as before |
| deployment | [bin/settings.ini:48](file:///D:/TRTH_SERVER_20261028-main/bin/settings.ini#L48) | `EnableBroadSystemMappings=true`; [bin/settings.ini:22](file:///D:/TRTH_SERVER_20261028-main/bin/settings.ini#L22) `EnableTimedOutCheck` false→true (socket reaper, Agent and RoomServer read the same key) |
| build inputs | [AgentServer.csproj:961](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.csproj#L961), 23 `tools/run_*.sh` | the new file added to the project and to every isolated compile list that builds `ProtocolProfile.cs` |

Measured on the built binary (`tools/post_build_gate_probe.ps1`): **RX 470 and TX 470 pairs active**
out of 635 non-identity manifest rows per direction, up from 5 and 3.

Systems whose gate is opened by this and was already reachable: Login/Authentication/Character
(unchanged authorized pairs), Lobby, Shop (`111->720`, `1004->429` now translate), Logout (`780->1764`),
Game options, Avatar, LiveMsg, plus the whole registered request set the manifest names.

## 2. Could not be enabled — exact reason

**a) 165 RX / 164 TX manifest rows stay untranslated (technical constraint).** The shipped resolvers
throw `ArgumentException` when a map's output is also one of its inputs, and that construction happens
per connection at `ClientConnection.cs:98` — a chained set stops every client from connecting. Reason
split, computed from the same walk the shipped class runs: RX 88 rows dropped as *output-collision* +
77 as *input-collision*; TX 93 + 71; duplicate-key (ambiguity) exclusions = 0 both ways. Each dropped
pair keeps exactly the behaviour it has today (passes through untranslated). The guard was **not**
relaxed: relaxing it is the false-positive mis-translation the campaign proved (`1555->71` + `71->914`).

**b) Anti-Cheat / hash family — explicit security restriction.** `HashCheck=false`
([bin/settings.ini:15](file:///D:/TRTH_SERVER_20261028-main/bin/settings.ini#L15)), `EnableXignCode`
absent (→ false), and the stored rows `EnableAgentHashCheck`, `useAgentHashCheck`, `useEasyAntiCheat`,
`useHackingScreenShot` are forced to `false` by the shipped code itself at
[ServerSettingHolder.cs:31-35](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Holders/ServerSettingHolder.cs#L31).
Owner rule: "Do not touch Anti-Cheat." Left as is.

**c) Database-stored feature flags — item 10 forbids DB writes.** Of the 52 keys the two
`ServerSettingHolder` classes actually parse, exactly 6 are boolean gates; their stored values in
[bin/database/tr_game_db_utf8mb4.sql](file:///D:/TRTH_SERVER_20261028-main/bin/database/tr_game_db_utf8mb4.sql)
are `competitionEventOn=true`, `useThankOfferingSystem=true` (already ON — the Agent logs
`ThankOfferingSystem LoadSchedule:0` and the Room log `LoadTowerQuizInfo Done!`), and
`useMapNumByRoomKindIDCheck=false`, `UseBonusStageSystem=false`, `useEasyAntiCheat=false`,
`useXignCode=false`. The first two are the only genuine system gates still off:
`UseBonusStageSystem` gates the bonus-stage draw at
[RoomServer/RoomServer.Structuring/NormalRoom.cs:2456](file:///D:/TRTH_SERVER_20261028-main/RoomServer/RoomServer.Structuring/NormalRoom.cs#L2456),
`useMapNumByRoomKindIDCheck` makes room joins *stricter* (a validation, not a system) at
[RoomServer/RoomServer.Packet/RoomServerHandle.cs:221](file:///D:/TRTH_SERVER_20261028-main/RoomServer/RoomServer.Packet/RoomServerHandle.cs#L221).
Enabling either needs an `UPDATE tblserversettinginfo` (or a GM tool) by the owner; editing the dump
file would not change what the running server reads.

**d) `useLoginTrafficManager` left false — deliberate.** The key now works ([Form1.cs:656](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer/Form1.cs#L656)),
but switching login to the queued path changes the one flow the owner is about to re-test live. Flip it
by setting `useLoginTrafficManager=true` in [bin/settings.ini:19](file:///D:/TRTH_SERVER_20261028-main/bin/settings.ini#L19) and restarting, if the queued login path itself is what you want to exercise.

Nothing else in the enable surface is off: `ServerStatus.isReady` and `CanShopOperation` are forced true
by `AutoEnableServerWhenDatabaseReady()` at DB-ready (proven at runtime, §5); `enableUseLuckyBag` is
true; `ServerStatus.ServerOpen` and `ServerStatus.TowerEventEnable` have **zero readers** in the Agent,
so they are dead fields, not disabled systems; all 29 keys the Agent reads exist in the ini except
`ClientProfileId` (default `R187237` is correct) and `EnableXignCode` (b).

## 3. NOT IMPLEMENTED (recorded, not pretended enabled)

Verified by counting opcode-manifest rows and source files for each name:
`KNIGHT_OF_FLOWER` — 0 manifest rows, 0 source files. `STEPPED_BIRTHDAY` — 0, 0.
`LALA` — 0 manifest rows; the only occurrence is a character-kind label in `TRCommon/eCharacterKind.cs`.
`RAINBOW`(League) — 0 manifest rows; only rank-kind labels in `eRequestRankKind.cs` / `eRoomAgentProtocol.cs`.
These have no handler and no wire name, so no mapping or flag can bring them up.
`GARDEN` is **not** in this list: it is implemented Room-side
([RoomServer/RoomServer.Packet/RoomServerHandle.cs](file:///D:/TRTH_SERVER_20261028-main/RoomServer/RoomServer.Packet/RoomServerHandle.cs),
`GameRoom_RumbleGardenActionAck.cs`) and travels the Agent→Room channel, which is not the client
RX/TX translation table.

## 4. Files changed

Production: `BroadTestMappingSet.cs` (new), `OpcodeRxResolver.cs`, `OpcodeTxResolver.cs`,
`ProtocolProfile.cs`, `Conf.cs`, `Form1.cs`, `ClientConnection.cs`, `AgentServer.csproj`.
Instrument: `tools/post_build_gate_probe.ps1` (its `GetMethod('Create')` became ambiguous once the
overload was added — bound to both signatures explicitly and added the broad-table checks),
23 × `tools/run_*.sh` (new source added to the compile lists).
Deployment (never staged): `bin/settings.ini`.
Authorization record untouched: `ApprovedRxEntries`/`ApprovedTxEntries`, `LoginPathRegister.IsOwnerApproved`,
`tools/approved_activation_set.js`.

## 5. Build result and validation

`MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release` → **exit 0**; all five `bin/*.exe`
rebuilt 2026-11-13 15:44. No new warnings; the warnings printed are the pre-existing legacy field/enum
ones.

Essential validation, each with its own run:
- `tools/post_build_gate_probe.ps1`: `BroadTestMappingSet.RxEntries = 470`, `TxEntries = 470`,
  `ExcludedRxCount = 165`, `ExcludedTxCount = 164`; constructing the broad profile with both gates true
  does not throw (that construction is the guard test); `Rx.Resolve(1456)=345`, `Tx.Resolve(1071)=1544`,
  `Rx.Resolve(217)=716`; **approved RX/TX displaced by broad = 0**.
- `node tools/approved_activation_set.js` → `ARMED_APPROVED — armed rx=5 tx=3 gates=on/on permitted=8`
  (the owner's activation record is byte-for-byte the authorized set).
- `run_rx_acceptance` / `run_descriptor_acceptance` / `run_tx_collision_proof` / `run_protocol_surface_acceptance`
  / `run_increment9j_acceptance` (167/167 redaction checks) / `run_increment9g_citation_acceptance`
  (73 passed, 0 failed) — all green.
- **Runtime proof, one instance of each process**, from [bin/Logs/Agent/Info/20261113_155312_Agent.log](file:///D:/TRTH_SERVER_20261028-main/bin/Logs/Agent/Info/20261113_155312_Agent.log):
  line 6 gates, line 7 `EnableBroadSystemMappings=true useLoginTrafficManager=false
  mappingPairsAuthorized=rx:5/tx:3 mappingPairsBroad=rx:470/tx:470
  manifestRowsExcludedByChainGuard=rx:165/tx:164`, line 12 listening on 127.0.0.1:9153,
  line 19 `Load ServerSetting Count: 1497`, tail `Database ready; auto-enabling CanShopOperation and
  SetServerReady` → `Set CanShopOperation : true` → `Set Server Ready : true`, and `Connected to
  RoomServer My ID:1`. Room log tail: `RoomServer ready (AgentClient started)`.

This is build + construction + startup evidence. **No Client was connected and Lobby is still unproven**
— that needs the owner's live session.

## 6. Launching the fully enabled test server

Nothing is duplicated: one process per role. From `D:\TRTH_SERVER_20261028-main\bin`, in this order
(Agent first; it retries until RoomServer answers):

```
AgentServer.exe            LoadBalanceServer.exe        RoomServer.exe
RelayServer.exe            CommunityAgentServer.exe
```

The five are running now (PIDs 5988 / 2232 / 10812 / 2780 / 15140 at 15:53), already reading the enabled
configuration, so the Client can be started against `127.0.0.1:9153` without a restart.
Revert to the owner-authorized narrow set at any time by setting `EnableBroadSystemMappings=false` in
[bin/settings.ini:48](file:///D:/TRTH_SERVER_20261028-main/bin/settings.ini#L48) and restarting the Agent — the authorized 5/3 table is
still what that path loads.

---

## 7. Addendum at Task 14.2 delivery (2026-11-15) — the table's composition moved twice, its populations did not

This report described the broad table as the manifest walk alone. Two Task 14 priorities then added **demand
rows** — manifest pairs taken *before* the walk so they win the number, each with the capture observation that
justifies it written next to it in [BroadTestMappingSet.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs):

| from | demanded before the walk | rival the walk had been keeping instead |
|---|---|---|
| 14.1 (bag) | RX `810→80`, TX `1435→1438` | RX `685→810` + `80→798`, TX `565→1435` |
| 14.2 (shop) | RX `1789→142`, TX `971→1913`, `778→1623`, `171→1937`, `1335→1727` | RX `142→428`, TX `1132→971`, `1623→1570`, `1937→754`, `1585→1335` |

**The populations in §5 are still 470 / 470 kept and 165 / 164 excluded, and that is not an accident.** A demand
does not add a pair to the table: the pair it names was *already* being refused by the walk (which is precisely
why the feature was dead), so taking it first converts one refusal into a keep and pushes the rival that had
held the number into the refusal set instead — one row out, one row in, per demand. Both acceptance suites prove
the arithmetic from the compiled resolvers rather than from this prose (`run_task14_1_acceptance` 69 checks,
`run_task14_2_acceptance` 101 checks), and `tools/explain_broad_mapping_walk.js --displaced` prints the cost per
demand: **2** for the bag request RX pair (it takes a number that was both an input and an output in the manifest)
and **1** for each of the other six, so seven demands displace eight manifest rows between them while the kept and
excluded totals stay where §5 put them.

Two claims of this report therefore need their scope stated, because Task 14 read real traffic where this report
had none:

- §5's **"No Client was connected"** was true of the 15:53 boot-verification and is no longer the whole picture;
  the owner's Client did connect from 08:59Z the same day, and the register that window produced is what 14.1 and
  14.2 were built from. Roadmap row 26 carries that re-measurement.
- §6's line numbers into `bin/settings.ini` have moved with the file (that key is at line **52** today, measured),
  which is exactly why every switch in this campaign is read by **key name and value** — `approved_activation_set.js
  --flags`, `tools/post_build_gate_probe.ps1`, and the `IniValue` helper added for the capture keys — and not by
  remembered line number.

Nothing in this addendum changes what §2 and §3 record as un-enableable or **NOT IMPLEMENTED**; 14.2 in fact
reinforces §3, because it declined to activate `ENTRY_SYSTEM_SHOP_SCHEDULE_REQ` (raw 1117, 21 connections asking)
on finding only a synthetic "open, never closes" stub behind it
([Task14_2_Shop_Recovery.md §6](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/Task14_2_Shop_Recovery.md)).
