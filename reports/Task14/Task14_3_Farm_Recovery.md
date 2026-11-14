# Task 14.3 — Farm / Public Park entry recovery

Target client: **R187237 only**. Date: 2026-11-15. Owner window: 21:00–07:00 (Thailand).
Investigation and implementation report for priority **14.3** of `Task 14 — Legacy System Recovery &
R187237 Compatibility`.

The headline is a refusal, so it needs saying up front: **this increment wrote no demand row for farm and no
demand row for the park.** The pair that would route the farm request exists in the manifest and is reachable
in code, and putting it into the mapping table would break two systems that are translating live traffic right
now — which Task 14 §1 forbids ("Do not silently remove legacy functionality to make a test pass") and §2 P3
forbids in the other direction ("Do not simply force the client into a place or return a fake success
response"). What was implemented instead is the instrument that measures that refusal to the connection, so
the decision the owner makes next is made against numbers rather than against a paragraph.

---

## 1. Original observed bug

> **Farm / Public Park**
> The player cannot enter Farm / Public Park. Investigate both systems and identify whether they share a
> common entry flow.
> Inspect: Client request and server response. RX/TX opcode mapping. Entry handlers. Server-side place/room
> routing. Place registration. Farm and Public Park initialization. Player state and character validation.
> Database dependencies. Required configuration. Legacy map and place definitions. Missing services or
> registrations. R187237 protocol differences.
> Determine exactly where the entry flow stops. **Do not simply force the client into a place or return a
> fake success response.**
> Expected: enter Farm, enter Public Park, initialization completes, player state correct, returning to Lobby
> works, existing place/room functionality not broken.

Two questions were asked, and they have two different answers:

* **Do they share a common entry flow?** Yes — measured, not inferred. The park is not a second opcode. It is
  a sub-command word inside the *same* farm packet (§4, D17). One blocked inbound number therefore blocks
  both systems, and the repair would have been one pair, not two.
* **Where does the entry flow stop?** At the first byte the server reads. The farm request arrives on wire
  1192, is not translated, is read as logical 1192, and logical 1192 belongs to a different system — the
  combination shop — which answers it (§4). Nothing after that point in the list is reached at all.

Three items on the inspect list turn out **not** to be the blocker, and §4 shows the measurement for each:
farm initialization runs at login, the RoomServer service is registered in the live boot, and the place/map
number is a constant rather than a table lookup.

## 2. Source files and execution flow actually traced

Every line number below was re-read from source in this increment; none is copied from a previous report.
The flow is given in the order a frame would travel it, with the state each stage is actually in.

| # | stage | file:line | state |
|---|---|---|---|
| 1 | client sends the farm packet | `bin/Logs/Agent/opcodes_seen.tsv` — `C->S raw=1192 len=5` | observed in 22 of 31 captured connections |
| 2 | RX opcode resolution | `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:436` `num = Profile.Rx.Resolve(wire, out rxMappingApplied);` | **stops here** — 1192 is not a key of the shipped table, so `Resolve` returns 1192 with `applied=false` |
| 3 | identity 1192 is another system's number | `AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs` `eServer_COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_REQ = 1192` | the frame is dispatched as the shop request |
| 4 | the case it actually lands in | `ClientConnection.cs:1175` → `:1176 CombinationShopHandle.Handle_ItemDetailInfo(...)` | two lines of source away from the case it wanted |
| 5 | what the client receives | `AgentServer/AgentServer.Packet/CombinationShopHandle.cs` answers unconditionally → wire 595, 24,966 bytes | observed 2–9 ms after the farm frame, in all 22 connections |
| 6 | the case it wanted | `ClientConnection.cs:817` `case Opcodes.eServer_FARM_REQ:` | reachable only if logical 1122 arrives |
| 7 | nested protocol switch (44 cases) | `ClientConnection.cs:820` `EnterFarm_REQ`, `:823` `CreatePublicFarm_REQ`, `:829` `PublicFarmList_REQ`, `:833` `GetMyFarmInfo_REQ`, `:851` `GetMyFarmItemList_REQ`, `:857` `FarmItemAttr_REQ`, `:879` `SearchFarmByUserNum_REQ`, `:931` `default:` log-and-drop | present and complete for everything the client was observed to send — except `SearchFarm_REQ` (§4, D19) |
| 8 | entry handler | `AgentServer/AgentServer.Packet/FarmHandle.cs:23` `Handle_EnterFarm` | implemented |
| 9 | farm initialization / player state | `AgentServer/AgentServer.Holders/LoginTrafficManager.cs:163` `Client.SendAsync(new LoginFarm_GetMyFarmInfo(currentAccount, last));` → `AgentServer/AgentServer.Packet.Send/LoginFarm_GetMyFarmInfo.cs:23` `usp_Farm_GetMyFarmInfo` → sets `User.MyFarmUniqueNum` and `User.MyFarmInfo` | runs at login for a named character; not the blocker |
| 10 | place/room routing | `FarmHandle.cs:39` existing-room lookup in `Rooms.RoomList` by `FarmIndex`; `:41–51` `RoomSettings{ RoomKindID = 75, MapNum = FarmMapNum(...) }`; `:52` `ServerStatus.ToRoomServer(new RM_CreateFarmRoom_PlayerInfo(...), 0)`; `:57` `RM_PlayerEnterRoom` for the existing room | implemented; untested because stage 2 never lets a frame reach it |
| 11 | map / place definition | `FarmHandle.cs:1143` `internal static int FarmMapNum(MyFarmInfo info) { _ = info; return 1; }` | the farm map number is a constant — no place table is consulted, so "legacy map and place definitions" cannot be the blocker |
| 12 | the room-service actor | `AgentServer/AgentServer.Structuring/ServerStatus.cs:59` `ToRoomServer(NetPacket, int RoomServerID)`; `:64` picks `RoomServerList.Values.OrderBy(_ => Guid.NewGuid()).FirstOrDefault()` when `RoomServerID == 0`; `:66` `TryGetValue` otherwise | if `RoomServerList` were empty, `:64` would `NullReferenceException` into `FarmHandle.cs:62`'s catch and the client would get **no reply at all** |
| 13 | that registration actually happened | `AgentServer/AgentServer/RoomServer.cs:47` `RoomServerList.Add(rsp.ConnectedRoomID, base.Sender);` — logged as `bin/Logs/Agent/Info/20261115_021520_Agent.log:54` `02:15:26.313 +07:00 [INF] Connected to RoomServer My ID:1` | the service exists in the running deployment; "missing services or registrations" is not the blocker either |
| 14 | room-server side of the same packet | `RoomServer/RoomServer/AgentServer.cs:106` `case RMProtocol.RM_EnterFarm_PlayerInfo_REQ:`, `:109` `RM_EnterPublicFarm_PlayerInfo_REQ`, `:112` `RM_ReloadFarmMapInfo_REQ` | handlers exist in the sibling process |
| 15 | farm reply half | `R187237OpcodeTable.cs:418` `eServer_FARM_ACK (raw 1211, logical 1958)`; register `S->C raw=1211 logical=1958 map=yes len=101|108` in 22 connections | **works** — server-initiated farm traffic already reaches this client. Only the request half is blocked |

## 3. Database dependencies

Nothing in this increment read, wrote, altered or migrated a database, and no dependency below was exercised —
they are listed because P3 asks for them and because the entry flow would use them if it were reachable.

| dependency | where | status |
|---|---|---|
| `usp_Farm_GetMyFarmInfo` | called by `LoginFarm_GetMyFarmInfo.cs:23` at login; defined in `database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql` (2 occurrences of the name: the `CREATE PROCEDURE` and its reference) | present in the starter schema the owner's deployment was built from; **not** verified against the live server, which this task may not open |
| farm data tables | the same starter file defines `gamedatafarmitemincludingattr`, `gamedataguildfarmattr`, `gamedataguildfarmitemattr`, `gamedataguildfarmiteminfo`, `gamedataharvestablefarmitem`, `essenfarmharvestbuildingmakeitemlist`, `essenfarmharvestbuildingmaterial`, `essenfarmharvestinstallmax` | present as DDL; row contents unknown |
| `Rooms.RoomList` / `Rooms.PublicFarmRoom` | in-memory, `FarmHandle.cs:39` and `AgentServer/AgentServer/RoomServer.cs:57` (`RemoveFarmRoom`) | not a database dependency; the farm room lives in the RoomServer process |
| no schema change is implied | — | see §8 |

The honest limit: whether the owner's live database currently has a farm row for the tested character is
unknowable from here without a query, and Task 14 §4 forbids running one. That is recorded as blocker B-4 in
§13 rather than guessed around.

## 4. Root cause, with the evidence

**Root cause: the farm request's inbound wire number is already spoken for, and the pair that would claim it
is illegal in the shipped table.**

Four measurements, each reproducible with the command printed under it.

**(a) The frame arrives and is not translated.** `bin/Logs/Agent/opcodes_seen.tsv`, 22 of 31 connections:

```
02:17:41.882  C->S  raw=1192  logical=1192  map=no   len=5
02:17:41.886  S->C  raw=595   logical=1641  map=yes  len=24966
```

Unmapped numbers pass through as their own identity, and identity 1192 **is** a defined logical number —
`eServer_COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_REQ` — cased at `ClientConnection.cs:1175`, two lines below
`Opcodes.cs`'s definition and four lines of source away from the `eServer_FARM_REQ` case at `:817`. The client
asked to enter a farm and was answered, four milliseconds later, with the combination shop's item-detail
payload. Suite checks D03, D10, D11, D12, D13, D14, D15, E15, E18.

**(b) The park is the same packet, so the park's answer is this answer.** `ClientConnection.cs:823`
(`CreatePublicFarm_REQ`) and `:829` (`PublicFarmList_REQ`) are cases *inside* the `eServer_FARM_REQ` switch, not
top-level opcodes. Suite check D17. The three farm sub-commands the retained capture bodies actually show the
client sending — `0x16 GetMyFarmInfo`, `0x26 GetMyFarmItemList`, `0x2D FarmItemAttr` — are all cased (`:833`,
`:851`, `:857`, check D18), so nothing but the inbound number stands between this client and the handlers.

**(c) Demanding the pair is not a free repair. It costs two live systems, in each direction.**

```
$ node tools/explain_broad_mapping_walk.js --candidate "RX:1192:1122,TX:1122:1192"
CANDIDATE RX 1192->1122 (eServer_FARM_REQ)
  today : RX 1192 DROPPED(output-is-kept-input(chain)) (would emit 1122)
  seeded: RX 1192 kept->1122
  populations kept=470->469 excluded=165->166 (dupKey=8 chain=166)
  cost: 2 manifest row(s) change kept-state
    LOST RX eServer_COMPETITION_EVENT_PLAYERCOUNT_LIST_REQ(1122->455 now input-is-kept-output(chain))
    LOST RX eServer_COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_REQ(1614->1192 now output-is-kept-input(chain))
CANDIDATE TX 1122->1192 (eServer_FARM_REQ)
  ...
  populations kept=470->469 excluded=164->165 (dupKey=10 chain=165)
  cost: 2 manifest row(s) change kept-state
    LOST TX eServer_COMPETITION_EVENT_PLAYERCOUNT_LIST_REQ(455->1122 now output-is-kept-input(chain))
    LOST TX eServer_COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_REQ(1192->1614 now input-is-kept-output(chain))
```

Those four displaced pairs are not hypothetical. The census
(`reports/Task14/evidence/Task14_3_4_lobby_systems_census.tsv`, kinds `refused-rival-side`) measures them in
the owner's own traffic: raw 1614 is translated into 1192 in **22 connections** and raw 1122 into 455 in
**22 connections** (checks E16, E17), and the 24,966-byte reply in (a) is what the shop pair produced.
`kept=470->469` is a **shrink**: the demand mechanism can add a pair to the kept set only by evicting another,
because a number cannot be a key twice.

**(d) Worse than a cost — the shipped resolver refuses to construct at all.** `1614 -> 1192` stays kept, so
1192 remains a raw key, and seeding `RX 1192 -> 1122` hands `OpcodeRxResolver` a chain. Its own invariant
(`AgentServer/AgentServer.Structuring.Opcode/OpcodeRxResolver.cs:62`) throws:

```
RX mapping chain detected: raw 1614 -> logical 1192 is itself a raw key
Parameter name: approvedPairs
```

Suite check D07 reproduces that exception inside the test and D08/D09 prove the shipped RX and TX sets
construct cleanly (470 entries each) — so the exception indicts the farm pair, not the table. A resolver that
throws at construction is a server that stops accepting connections: this is not a degraded farm system, it is
every system.

**What the refusal protects, and what it does not claim.** Refusing keeps the two round trips that are working
today (the shop's item-detail exchange and the competition event's player-count exchange) and leaves farm where
it was. It does not make farm work, and the report does not say otherwise.

**(e) The park has a second, smaller gap that is *not* the mapping, recorded rather than fixed.**
`FarmProtocol.SearchFarm_REQ = 0x43` has **no case** in the farm switch; it falls to
`ClientConnection.cs:931 default:` which logs `Unhandled farm nested … redacted=yes` and drops the frame
(check D19). Fixing the inbound number would leave that sub-command still unhandled.

**(f) The client's own park numbers have no server-side counterpart — so there is no pair here to demand.**
`csv/trgame_unpacked_opcode.csv` names `1222,eServer_PARK_ROOM_LIST_REQ` and `1455,eServer_MAKE_PARK_ROOM_REQ`.
On the server, 1222 is `eServer_WEDDING_SUIT_FOR_DIVORCE_ACK` (its TX side is kept as `1136 -> 1222`, an
unrelated system) and 1455 appears as neither a raw nor a logical value in any manifest row, and no member of
`Opcodes.cs` contains the string `PARK` at all. Both numbers are measured as carrying **0 rows** in the
retained corpus in both directions (checks D20, D21, D22, E20). This is a difference between the two builds,
not a mapping gap, and Task 14 §1 forbids inventing a pair to close it.

## 5. Files changed

Production source: **none.** No handler, dispatcher, resolver, packet class or configuration file was modified
for farm or for the park.

| file | change |
|---|---|
| `AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs` | touched by this Task 14 increment only for the *other* two systems (item attributes `1967->1955`, check-in reply `197->1731`, both documented in §6 note and in `Task14_4_DailyCheckin_Recovery.md`). **No farm or park row was added** — `DemandedRxPairs` still has 3 entries and `DemandedTxPairs` 6, pinned by check F07 |
| `tools/gen_task14_3_4_census.js` | new. Renders the lobby-systems census; derives rivals by replaying the shipped walk rather than copying a list |
| `reports/Task14/evidence/Task14_3_4_lobby_systems_census.tsv` | new artifact, 42 subjects. Two of the four FOCUS pairs are `kind=refused-*`, i.e. the refusal is measured with the same rows as the acceptances |
| `tools/tests/Task14LobbySystemsAcceptance.cs` | new suite; section D (22 checks) is the farm and park verdict |
| `tools/run_task14_3_4_acceptance.sh` | new runner; step 0b re-measures the refusal and fails with `REFUSAL UNSUPPORTED` if the cost ever stops matching this report |
| `tools/explain_broad_mapping_walk.js` | `--candidate` / `--displaced` output used by the two above (modified earlier in this Task 14 chain) |

## 6. Exact implementation details

The instrument is the implementation here, so its design choices are the ones worth recording.

* **Rivals are derived, never transcribed.** `gen_task14_3_4_census.js` calls `walk.build(rx, withDemands,
  extra)` — the same function `explain_broad_mapping_walk.js` uses — and diffs the kept-state of every manifest
  row whose key or value touches a focus pair. For an *accepted* pair the baseline is the walk **without**
  demands (what the rival's fate would have been had the demand never been written); for the *refused* farm
  pair the baseline is the shipped walk and the diff is what accepting **would** cost. Using the wrong
  baseline makes a cost read as zero, which is how a refusal quietly becomes an approval.
* **The refused pair is a first-class FOCUS row.** `{ label: 'RX refused', dir: 'C->S', accepted: false,
  pair: [1192, 1122], name: 'eServer_FARM_REQ' }`, plus its TX orientation. A census listing only the accepted
  demands would make the refusal look unexamined; the generator refuses to run at all if a FOCUS pair does not
  match the manifest row it names, in that direction.
* **`LineBetween`, not `Contains`.** "This park sub-command is handled" is a claim about the nested
  `eServer_FARM_REQ` switch. The same `FarmProtocol` spellings appear in other switches, so a file-wide search
  would answer a different question. Check D17 therefore searches only between `case Opcodes.eServer_FARM_REQ:`
  and the next top-level `case Opcodes.eServer_ALONERUN_START_GAME_REQ:`.
* **The runner re-measures rather than re-reads.** Step 0b runs
  `node tools/explain_broad_mapping_walk.js --candidate "RX:1192:1122,TX:1122:1192"` and requires the output to
  still contain `cost: 2 manifest row` and `kept=470->469`. If a later increment changes the table so the farm
  pair becomes cheap, this report's refusal stops being supported and the runner says so in one line — the
  refusal has to be re-argued, not re-worded.
* **Register-growth floor.** Check E02 requires ≥ 4,226 rows and E03 ≥ 31 connections, so the census cannot be
  re-rendered from a truncated corpus and still pass.
* **Note on the two demands that *were* written in this increment.** `RX 1967 -> 1955` (per-item attributes)
  and `TX 197 -> 1731` (daily check-in reply) belong to P1's follow-on and to 14.4 respectively. They are
  judged by sections A/B and C of this same suite and are documented in
  `reports/Task14/Task14_4_DailyCheckin_Recovery.md` and `reports/Task14/Task14_Overall_Progress.md`; they are
  listed here only so §5's "no farm row was added" cannot be misread as "nothing was added".

## 7. Opcode changes

**For farm and for the park: none.** No pair was added, removed or reordered in any list — approved,
demanded, descriptor-permitted or broad.

| set | count before this increment | count after |
|---|---|---|
| `ApprovedRxEntries` / `ApprovedTxEntries` (owner's authorization record) | 5 / 3 | 5 / 3 |
| `DemandedRxPairs` / `DemandedTxPairs` | 3 / 6 | 3 / 6 (neither farm orientation is in them — check D02) |
| broad table kept populations | RX 470 / TX 470 | RX 470 / TX 470 |
| broad table excluded | RX 165 / TX 164 | RX 165 / TX 164 |
| `EnableBroadSystemMappings` | `true` in `bin/settings.ini:52`, `false` as the compiled default (`Conf.cs:234`) | unchanged (checks F01, F02) |

The refused candidate, recorded so the next reader does not have to re-derive it: `RX 1192 -> 1122` and
`TX 1122 -> 1192`, from `R187237OpcodeTable.cs:413` `eServer_FARM_REQ (1192, 1122)`. It would cost, per the
census, `RX 1122->455` (`eServer_COMPETITION_EVENT_PLAYERCOUNT_LIST_REQ`), `RX 1614->1192`
(`eServer_COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_REQ`) and their TX mirrors, and it throws the chain invariant.

## 8. Database changes proposed

**None.** No schema change, no migration, no stored-procedure edit, no table or column name invented. §3 lists
the dependencies the flow would use, all of which are already present in the starter file. Nothing in this
increment requires owner authorization on the database side.

## 9. Build result

`Release`, whole solution, after the two unrelated demand rows were added and after this suite was written:

```
$ "…/MSBuild/Current/Bin/MSBuild.exe" TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo
exit=0    123 warning lines    0 error lines
  RoomServer -> D:\TRTH_SERVER_20261028-main\bin\RoomServer.exe
  TRServerSetup -> D:\TRTH_SERVER_20261028-main\bin\TRServerSetup.exe
```

Log: `%TEMP%/task14_3_4_rebuild.log`. The 123 warning lines are the pre-existing field-usage and obsolete-API
set already present before Task 14 — by code, CS0169 ×55, CS0414 ×24, CS0649 ×21, CS0219 ×9, CS0618 ×6,
CS0660 ×4, CS0661 ×4. No source was changed to silence any of them, and none was introduced. No
server process was running at build time, so nothing was replaced under a live process.

## 10. Automated test results

`bash tools/run_task14_3_4_acceptance.sh` → **`TASK 14.3/14.4 LOBBY SYSTEMS ACCEPTANCE PASSED (105 checks)`**,
exit 0. Per section: A 16, B 14, C 24, D 22, E 21, F 8.

The farm-relevant checks:

| check | what it proves |
|---|---|
| D01 | `eServer_FARM_REQ` is a real manifest pair `(1192, 1122)` this suite *could* have demanded |
| D02, D03 | it is in neither demand list and in neither broad direction, so 1192 still arrives untranslated — the refusal is recorded, not hidden |
| D04, D05, D06 | both rivals are kept today, in both directions, so the refusal protects two round trips rather than one |
| D07, D08, D09 | seeding the farm pair makes `OpcodeRxResolver` **throw** the chain exception, while the shipped RX and TX sets construct cleanly at 470 each |
| D10–D13 | `:817` dispatches logical 1122 into the `FarmProtocol` switch, `FarmHandle.Handle_EnterFarm` exists, and the untranslated 1192 lands in the shop case at `:1175` that answers with the 24,966-byte frame on wire 595 |
| D14–D16 | the shipped resolver's own verdict: `Resolve(1192)=1192 applied=False`, `Resolve(1614)=1192 applied=True`, `Resolve(1122)=455 applied=True` — three claims on two numbers |
| D17, D18 | the park's `PublicFarmList_REQ` / `CreatePublicFarm_REQ` cases sit *inside* the farm switch, and the three sub-commands actually observed are all cased — one blocked number, two blocked systems |
| D19 | `SearchFarm_REQ` (0x43) has no case and falls to log-and-drop — a park-side gap that is **not** the mapping, recorded instead of papered over |
| D20, D21, D22 | 1222 is the wedding-divorce ACK and no enum member names a park; neither park name is a manifest row and no row carries 1455; both numbers come from the client's own CSV |
| E15, E18, E19 | 44 farm-corpus rows on two meanings of one number; the shop reply that was actually sent; and the farm **reply** half already working on wire 1211 |
| E20 | the park's own numbers carry 0 rows inbound and outbound in the whole corpus |
| F07 | the file declares exactly nine literal demand rows (3 RX + 6 TX) — the count that proves no farm row crept in |

Runner steps: 0 re-renders the census and demands byte-identity; 0b re-runs `--displaced` and `--candidate` and
requires both the accepted costs (`cost=1` each) and the refused cost (`cost: 2 manifest row`,
`kept=470->469`) to still print, else `COST DRIFT` / `REFUSAL UNSUPPORTED`; 1 compiles and runs the suite.

Verification level (Task 14 §6, not promoted): **compiled code + retained register measurements.** It is not a
live test and it does not show a farm loading.

## 11. Regression results

Full delivery sweep, `bash tools/run_task14_1_sweep.sh`, log
`%TEMP%/task14_1_final_sweep.log` — **37 `RESULT PASS`, 3 `RESULT FAIL`, 2 `RESULT SKIPPED`**.

* `run_task14_3_4_acceptance.sh` PASS (the suite above, inside the sweep).
* `run_task14_1_acceptance.sh`, `run_task14_2_acceptance.sh`, `run_rx_acceptance.sh`,
  `run_tx_collision_proof.sh`, `run_protocol_surface_acceptance.sh`, all `run_increment7/8/9*/10…25` suites and
  the `9I/9J` redaction mutation controls: PASS.
* The two SKIPPED lines are correct and are not counted as green:
  `tools/run_increment22_mutation_controls.sh` — **not run, at the owner's standing instruction** — and
  `tools/run_task14_1_sweep.sh` (this script; running itself would recurse).
* The three FAILs are historical reproduction instruments refusing an armed tree, each by design:
  `run_increment22_scratch_dryrun.sh` (`PREFLIGHT FAILED: expected 2 empty approval lists… found 0`),
  `run_increment24_scratch_dryrun.sh` (`REFUSING to re-render … that record describes "rx=4 tx=2 permitted=6"
  but this tree is "rx=5 tx=3 permitted=8"`), `run_increment24_validation.sh` (same reason — its artifact is the
  record of a DORMANT tree). None is a regression: they are the preservation checks working.

No existing test was relaxed, edited or deleted to obtain these results, and no register, report or tool from
Task 12/13 was overwritten.

## 12. Live test status

**Not performed by this session, and not faked.** Task 14 §3 Phase E reserves client rendering for the owner,
and §7 forbids promoting a verification level. What the owner's live session *did* contribute is the corpus
this report measures: the 22 raw-1192 frames, the 24,966-byte shop replies they drew, and the RoomServer
registration line from the 02:15:20 boot.

Concise procedure for the owner, for the session after the decision in §13 is made — no Qoder automation, no
account handling, no credential:

1. Start `bin/AgentServer.exe` from its GUI (RoomServer already registers itself on boot, as it did at
   02:15:26). Leave `EnableBroadSystemMappings=true` as deployed.
2. Log in one existing character, reach Lobby, note the time to the second.
3. Open the private farm (Farm menu → enter). Expected today: **nothing happens** and the client receives a
   large combination-shop packet; that is the defect, not a hang.
4. Then the public park list, then create/join a public farm. Expected today: the same, because it is the same
   packet (§4b).
5. Return to Lobby and confirm the lobby is still usable and the shop's item-detail panel and the competition
   event's player-count list still work — these are the two systems the refusal protects.
6. Stop the server. Keep `bin/Logs/Agent/opcodes_seen.tsv` and the boot's `Info`/`Warning` logs; do not delete
   anything under `bin/Logs`. The register rows and the `Unhandled farm nested` warnings are what turn the next
   increment's claim into a measurement.

Owner-side rendering is level 6; until those frames exist, 14.3 stays "investigated, root cause measured,
repair refused and still open".

## 13. Remaining blockers

| # | blocker | who can clear it | what clearing it would take |
|---|---|---|---|
| B-1 | **The inbound number.** 1192 is claimed by `eServer_COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_REQ` as a raw key and 1122 by `eServer_COMPETITION_EVENT_PLAYERCOUNT_LIST_REQ` as one; taking either for farm evicts a pair that is translating in 22 of 31 connections today, and `RX 1192->1122` additionally throws the resolver's chain invariant | owner decision | a choice between three options, none of them mine to make: (i) accept the eviction and break a working system (refused here), (ii) move the *shop/competition* pairs to different numbers — which needs evidence that the client sends them on other wires, and today it does not, (iii) find a second farm number, which does not exist in this manifest. If the owner prefers, a live capture of the farm panel with the shop system disabled would at least settle which system the client really means by 1192 |
| B-2 | `FarmProtocol.SearchFarm_REQ = 0x43` has no dispatch case and falls to `ClientConnection.cs:931` log-and-drop | implementable, but only once B-1 is resolved — until then no frame can reach it, so any handler written blind would be untested code | an entry in the farm switch plus the body `FarmHandle` would need; Task 14 §1 "Do not invent these bodies" applies while the flow is unreachable |
| B-3 | The client's park numbers `1222 eServer_PARK_ROOM_LIST_REQ` and `1455 eServer_MAKE_PARK_ROOM_REQ` have no server-side counterpart, and no manifest row carries 1455 in either position | needs a mapping *source*, not a mapping decision | either a newer reference build that defines them, or the owner's confirmation that the park truly rides the farm packet (§4b already says it does for list/create). Inventing a server enum for them is forbidden by §1 |
| B-4 | Everything **after** stage 2 of §2 is unverified: whether the owner's live DB has a farm row for the tested character, whether `RM_CreateFarmRoom_PlayerInfo` produces a room, whether `Rooms.PublicFarmRoom` fills, whether returning to Lobby works | owner live test (§12) + a database read the owner must authorize | the entry flow has never reached those stages with this client, so no claim about them is made anywhere in this report |
| B-5 | Capture bodies do not survive a session: `protocol_dump.tsv` rotates and only three farm frames' bodies remain (in `.2`), which is why §4b's sub-command list is "three observed" rather than "all observed" | tracked as CAPTURE-1 (task #201) | a per-(direction, opcode) body budget in `ProtocolDump` + a documented `settings.ini` key with its rollback; schema v4 and fail-closed redaction stay unchanged |
