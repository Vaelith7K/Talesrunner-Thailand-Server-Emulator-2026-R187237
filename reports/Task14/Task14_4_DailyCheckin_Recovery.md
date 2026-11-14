# Task 14.4 — Daily Check-in (R187237) recovery

Target client: **R187237 only**. Date: 2026-11-15. Owner window: 21:00–07:00 (Thailand).
Investigation and implementation report for priority **14.4** of `Task 14 — Legacy System Recovery &
R187237 Compatibility`.

One mapping row shipped in this increment: `TX 197 -> 1731`. It moves exactly one packet — the daily check-in
panel's answer — from a wire the R187237 client reads as *a different system entirely* onto the wire the client
reads as its own check-in reply. Everything else P4 asked about was already implemented, and the two things
that still stop the panel are **not** in the mapping layer: the claim path needs a reward-schedule file that no
shipped code produces, and the reward configuration the deployment ships expired on 2026-10-31. Both are
recorded, neither was invented around.

The owner's sentence — "Daily Check-in still uses an older version" — turned out to be literally true in a way
nobody could have guessed from the UI: the server is running **two** check-in systems, the 2021-era one
(opcodes 2298–2301) and the newer one (`NEW_ATTENDANCE_*`), and the older one is the only one whose traffic
completes in the captured corpus (§4j). The newer one's *reply* was the frame that carried the old number.

---

## 1. Original observed bug

> **Daily Check-in still uses an older version.**
> Inspect: handlers, RX/TX protocol, reward configuration, daily reset logic, time-zone handling, user-specific
> check-in records, database tables and queries, claim reward flow, duplicate claim prevention, current client
> UI expectations, any newer reference implementation.
> **Do not guess the newer reward schedule or invent reward values.**
> Separate: 1 protocol compatibility, 2 server-side check-in logic, 3 database persistence, 4 reward
> configuration, 5 client-visible response.
> Expected: R187237 can retrieve check-in status, correct day displayed, claiming works, cannot claim twice for
> the same day, daily reset follows intended server time, existing check-in records preserved.
> "If newer reward definitions are unavailable, implement only the verified compatible system and document the
> missing configuration rather than inventing rewards."

Each requested separation, with the answer and the section that shows the measurement:

| # | separation | verdict | evidence |
|---|---|---|---|
| 1 | **protocol compatibility** | **was broken on the reply half only — repaired here.** The request half already resolved and reached its handler in 22 of 31 captured connections. | §4a, §4c; census rows `TX demand 197->1731`, `context attendance request RX 1615`; checks C13, C14, E11, E14 |
| 2 | **server-side check-in logic** | **not the blocker.** Both handlers exist, are dispatched, and ran. The claim handler is reached — by an unexpected route (§4e). | §2 stages 4–6, 10–12; checks C01–C05, C16–C18 |
| 3 | **database persistence** | **not the blocker.** The status query runs on every observed request; the claim path is transactional and already duplicate-safe. No schema change, no data change, no query executed by this task. | §3, §4h, §8; checks C05, C22, C23 |
| 4 | **reward configuration** | **is the blocker for claiming**, and it is missing twice over: the schedule *file* the code reads does not exist and nothing in the source writes it, and the schedule *table* the deployment ships ends at 2026-10-31 with its first ten days zeroed. | §4f, §4g; checks C19–C21, OBSERVATION C25 |
| 5 | **client-visible response** | **unproven here.** The reply now leaves on the client's own wire; whether the panel renders is level 6 and only the owner's screen can say. | §12 |

Expected-outcome checklist, stated honestly rather than claimed:

| expected | state after this increment |
|---|---|
| R187237 can retrieve check-in status | **routing repaired**; the reply is on wire 1731 in compiled code. Not yet seen rendering. |
| correct day displayed | the day comes from `fdClaimDate` rows the server reads back verbatim — no day is computed into the frame (§4i). Not yet seen rendering. |
| claiming works | **not working**, and not because of the mapping: two configuration gaps (§4f, §4g). Blocker C-1. |
| cannot claim twice for the same day | **already implemented**, by a database `PRIMARY KEY` and the `1062` handler, not by a client flag (§4h). |
| daily reset follows intended server time | resets at the **server machine's local midnight**; no timezone conversion exists anywhere in the file (§4i). Choosing a zone for the owner would be a guess. |
| existing check-in records preserved | nothing was written, deleted or migrated. `usernewattendanceclaim` has 0 starter rows and 0 rows created by this work. |

## 2. Source files and execution flow actually traced

Every line below was re-read from source in this increment. Two round trips are traced: the panel request
(what the owner sees fail) and the claim (what the owner has never been able to reach).

| # | stage | file:line | state |
|---|---|---|---|
| 1 | client sends the panel request | `csv/trgame_unpacked_opcode.csv:1604` names wire `1615` `eServer_NEW_ATTENDANCE_GET_USER_INFO_REQ`; register `C->S raw=1615 len=3` | observed in 22 of 31 connections |
| 2 | RX resolution | `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:436` `num = Profile.Rx.Resolve(wire, out rxMappingApplied);` | **already worked** — the walk keeps RX 1615→273 (`R187237OpcodeTable.cs:542`), so `map=yes` in every one of those 22 rows |
| 3 | dispatch | `ClientConnection.cs:1810` `case Opcodes.eServer_NewAttendanceGetUserInfo:` → `:1811` `AttendanceHandle.Handle_NewAttendanceGetUserInfo(this, b);` | reached. The cased spelling is an *alias*: `Opcodes.cs:671` and `:722` are two members of value 273 (check C02) |
| 4 | status query | `AgentServer/AgentServer.Packet/AttendanceHandle.cs:33-35` `SELECT fdClaimDate, fdRewardType FROM usernewattendanceclaim WHERE fdUserNum=@user AND fdClaimDate>=@start AND fdClaimDate<@end` | implemented; runs per request |
| 5 | month window | `:37` first day of `DateTime.Today`'s month; `:38` `.AddMonths(1)` | server-local; see §4i |
| 6 | per-day flags | `:44-46` one entry per day, `type==1` sets bit 1, `type==2` sets bit 2 | basic / premium claim flags |
| 7 | reply packet built | `AgentServer/AgentServer.Packet.Send/NewAttendanceGetUserInfoAck.cs:13` `ns.WriteOP(Opcodes.eServer_NEW_ATTENDANCE_GET_USER_INFO_ACK);`, `:14` `Write(0) // result`, `:15` `Write(claims.Count)`, `:18-20` per claim `long` + 2 × `bool` | the only writer of logical 197 in the tree (check C06); body 8 B when the list is empty — `pkt_len = 2 + 8 = 10`, which is exactly what the register recorded |
| 8 | TX resolution | `ClientConnection.cs:256` `ushort wireOp = Profile.Tx.Resolve(logicalOp, out txMappingApplied);` | **this was the defect.** Before the demand the walk dropped this pair — `TX 197 dropped(input-is-kept-output(chain))` — so logical 197 left as wire 197. Now `TX 197 kept->1731` (check C13) |
| 9 | client's reading of wire 197 | `csv/trgame_unpacked_opcode.csv:196` `197,eServer_GET_SERVERSETTING_INFO_CHANGED_ACK,b4` | the client called the frame a *different system's* packet; it has no reason to update a check-in panel from it |
| 10 | claim request | `csv/trgame_unpacked_opcode.csv:556` (561); `R187237OpcodeTable.cs:223` `(561, 771)`; walk keeps RX 561→771 | **already routed, no demand needed** (check C19). 0 rows in the corpus — nobody got far enough to claim (check E21) |
| 11 | claim dispatch | `ClientConnection.cs:1822` `default:` → `:1823` `PackedAckMap.TrySendEmptyAck(this, num, ...)` → `AgentServer/AgentServer.Packet/PackedAckMap.cs:254` `if (opcode == (ushort)Opcodes.eServer_NEW_ATTENDANCE_RECV_REWARD_REQ)` → `:257` `AttendanceHandle.Handle_NewAttendanceReward(client, reader, last);` | **reached.** The lobby switch has no case for 771 (check C17); the route is the fallthrough into `PackedAckMap` (checks C16, C18) |
| 12 | claim validation | `AttendanceHandle.cs:61-66` reward type must be 1 or 2, else failure ack; `:68` `TryClaimNewAttendance`; `:69` ack `claimed ? 0 : 1` | implemented |
| 13 | reward schedule read | `:83-84` `Logs/script/attendancerenewal/essennewattendancereward.txt` under the app base directory; `:85-89` if absent → `Log.Error("NewAttendance schedule missing: {Path}")` and `return false` | **stops here in this deployment** — `bin/Logs/script` does not exist (§4f) |
| 14 | today's group id | `:91-97` first line starting `yyyy-MM-dd` == `DateTime.Today`; `int.TryParse(fields[rewardType], out groupId)`; `:98` `groupId <= 0 → false` | no group id exists as a constant anywhere in the source (check C20) |
| 15 | reward lookup | `:105-106` `SELECT fdRewardType, fdRewardItem, fdRewardCount FROM essenrewardgroupdetail WHERE fdRewardGroupID=@group`; `:112` anything but `fdRewardType == 100` refuses the whole claim | implemented; data-side, see §4g |
| 16 | claim write + grant | `:121` `BeginTransaction()`; `:124-130` `INSERT INTO usernewattendanceclaim (fdUserNum, fdClaimDate, fdRewardType)`; `:134-141` `usp_giveItemByDescNum`; `:142-143` non-zero `ret` → throw; `:146` `Commit`; `:151` `Rollback` | one transaction; a half-applied claim cannot persist (check C23) |
| 17 | duplicate prevention | `:169-171` `PRIMARY KEY (fdUserNum, fdClaimDate, fdRewardType)`; `:155-158` `catch (MySqlException ex) when (ex.Number == 1062) → false` | server-side uniqueness, not a client flag (check C22) |
| 18 | claim reply | `AgentServer/AgentServer.Packet.Send/NewAttendanceRecvRewardAck.cs:13` `WriteOP(eServer_NEW_ATTENDANCE_RECV_REWARD_ACK)`; walk keeps TX 579→207, the wire `csv:206` names with that packet | already correct; no demand written (check C19) |
| 19 | the OTHER check-in system | `ClientConnection.cs:1813` / `:1816` case `eServer_ATTENDANCE_INFO_REQ` / `eServer_ATTENDANCE_REWARD_REQ` → `AttendanceHandle.cs:19` / `:175` → `usp_attendanceInfo` (`:200`) / `usp_attendanceReward` (`:261`); manifest rows `R187237OpcodeTable.cs:726-729` are **identity** (`2298,2298 … 2301,2301`) | live and completing in the same corpus (§4j) — this is what the owner is looking at |

## 3. Database dependencies

Nothing in this increment executed, altered or migrated anything. Every row below is a *source* reading: the
handler's SQL text and the starter schema the owner's deployment was built from
(`database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql`). Row counts are counts of statements in
that file, not of the live database, which this task may not open.

| object | referenced by | in the starter schema | starter data |
|---|---|---|---|
| `usernewattendanceclaim` | `AttendanceHandle.cs:34` (SELECT), `:125` (INSERT), `:169` (runtime DDL) | DDL at `:12532` | 0 INSERT statements — correct: it is per-player state |
| `essennewattendancereward` | **not queried.** `AttendanceHandle.cs:84` names it only as a **file**: `Logs/script/attendancerenewal/essennewattendancereward.txt` | DDL at `:4191` (11 columns: `fdDateTime`, `fdBasicRewardID`, `fdPremiumRewardID`, then lottery/winner pairs) | 245 rows, `2026-03-01 … 2026-10-31`, contiguous daily; the first 10 days have every reward id = 0 (§4g) |
| `essenrewardgroupdetail` | `AttendanceHandle.cs:106`; also `TutorialChannel.cs` | DDL at `:5444`, `fdRewardGroupID` indexed | populated (2 INSERT statements, 27,721 rows parsed; the group ids the attendance schedule names do exist — e.g. group 100006 has two rows, both `fdRewardType = 100`, the only type the claim accepts) |
| `usp_giveItemByDescNum` | `AttendanceHandle.cs:134` | defined at `:32102` | present |
| `userattendanceallowed`, `userattendanceinfo` | **no source reference at all** — reached, if at all, only inside the legacy procedures | DDL at `:11218`, `:11236` | 0 rows (per-player state) |
| `essenattendanceinfo`, `settingattendanceschedule`, `essenattendancereward` | **no source reference** — reached through `usp_attendanceInfo` / `usp_attendanceReward`, which `AttendanceHandle.cs:200` / `:261` call | DDL at `:673`, `:9217`, `:694`; procedures at `:16155`, `:16257` | populated, and the legacy schedule windows run to `2099-12-31` — which is why the old panel has never looked broken (§4j) |
| `usp_attendanceAllow` | **no source reference** | defined at `:16106` | present but never called by this server |

The asymmetry is the finding: the legacy system's configuration tables are filled and open-ended, the new
system's reward table is filled but **time-limited and expired**, and the new system's code does not read that
table at all — it reads a flat file nobody in this repository generates.

## 4. Root cause, with the evidence

**Root cause of the observed failure: the check-in reply's opcode number was never translated, so the client
received its own panel answer addressed to a different system.** The claim failure has a separate, data-side
cause, and the "older version" the owner sees has a third explanation. Seven measurements follow.

### (a) The reply left on the wrong wire, in every connection that asked

`bin/Logs/Agent/opcodes_seen.tsv`, 4,226 rows / 31 connections / sha256 `8d55d572aca4…`:

| direction | wire | logical | map | len | rows | connections | what the client calls that number |
|---|---|---|---|---|---|---|---|
| `C->S` | 1615 | 273 | **yes** | 3 | 22 | 22 | `eServer_NEW_ATTENDANCE_GET_USER_INFO_REQ` (`csv:1604`) |
| `S->C` | 197 | 197 | **no** | 10 | 22 | 22 | `eServer_GET_SERVERSETTING_INFO_CHANGED_ACK` (`csv:196`) |
| `S->C` | 1731 | — | — | — | **0** | 0 | `eServer_NEW_ATTENDANCE_GET_USER_INFO_ACK` (`csv:1720`) |

Twenty-two connections asked and twenty-two answers left; not one answer went to the number the client
associates with that answer. The 10-byte length is itself a confirmation of *which* packet it was: an empty
claim list is `result(4) + count(4)` (`NewAttendanceGetUserInfoAck.cs:14-15`), plus the 2-byte header. Checks
C13, C14, E11, E12, E14.

### (b) Why the number was not translated, and why that is a mapping defect rather than a code defect

The manifest already knew better: `R187237OpcodeTable.cs:581` `new Entry("eServer_NEW_ATTENDANCE_GET_USER_INFO_ACK", 1731, 197)`
— raw wire 1731, logical 197. The shipped broad table nevertheless dropped it, and the drop reason is the
interesting part. Measured against the same `build()` the shipped code walks
(`node -e` over `tools/explain_broad_mapping_walk.js`, TX direction):

```
TX without demands: kept197=no   drop197=input-is-kept-output(chain)   kept2021=->197   size=470
TX with demands:    kept197=->1731  drop2021=output-is-kept-input(chain) kept2021=no    size=470
```

`R187237OpcodeTable.cs:104` carries `eServer_GET_SERVERSETTING_INFO_CHANGED_ACK (197, 2021)`, whose TX
projection is `2021 -> 197`. Because that pair was kept first, the attendance pair — keyed on 197 — was
rejected as a chain, and 197 passed through as its own identity. So an answer that had no traffic, no writer
and no route to a socket was sitting on the number of an answer that had all three. Seeding the attendance
pair reverses exactly that: `kept=470->470`, nothing else changes population.

### (c) The displaced rival could never have fired, and that is measured four ways

The demand takes a number away from one manifest row. Four independent measurements say the eviction costs
this deployment nothing:

* `S->C` on 2021: **0 rows, 0 connections** — the wire it would have used never appears (check E13).
* `S->C` on 197 was already in use *by the attendance reply*, untranslated — i.e. the rival's output number was
  carrying someone else's traffic (census row `TX demand 197->1731 input`, 22 rows).
* `logical 2021` as an RX key: `197 -> 2021` **stays kept**, so the inbound half of that row is untouched (check A05).
* the only writer of logical 2021 is `AgentServer/AgentServer.Packet.Send/ServerSettingChange.cs:10`, and **all 5**
  constructions of that class under `AgentServer/` are `ServerStatus.ServerActor.Tell(...)` messages
  (`AgentServer/AgentServer/LBServer.cs:402, 404, 420, 421, 423`) — none is handed to a connection (check C12).

Its RX projection still works and its TX side now passes through untranslated, which was its behaviour before
this increment too — for every observable frame. Checks A05, A06, C09–C13, E13.

### (d) The consequence the owner actually observed: a retry storm, and it is in the logs at Warning level

`bin/Logs/Agent/Warning/20261115_021520_Agent.log` (22,326 lines total) contains **21,553** lines of one shape:

```
2026-11-15 02:17:42.311 +07:00 [WRN] RX raw=1615 logical=273 map=yes bytes=3
    raw_name=eServer_NEW_ATTENDANCE_GET_USER_INFO_REQ[CSV_UNIQUE]
    logical_name=AMBIGUOUS[AGENT_OPCODES_ENUM_DUP_VALUE(…)] login:true ip:127.0.0.1
```

96.5 % of that whole boot's warnings are the client asking for its check-in panel. The lines run
`02:17:42.311 … 02:23:46.805 +07:00` — 365 distinct seconds, peaking at **64 requests in one second**. Each one
was answered (stage 7 fires unconditionally, `AttendanceHandle.cs:56`) and each answer went to wire 197. A
client that receives a `SERVERSETTING_INFO_CHANGED` frame when it asked for an attendance panel has no reason
to stop asking. The request-side diagnostic lines prove the request half was never the problem.

*Instrument note, recorded rather than fixed:* the `logical_name=AMBIGUOUS[...]` string prints the same enum
member twice. `ProtocolDump.cs:513-536` builds the label from `Enum.GetValues`, then calls `Enum.GetName` —
which resolves **by value**, so for a duplicated value it returns the first member both times
(`Opcodes.cs:671` and `:722` are both 273). The *verdict* is correct — the value really is duplicated — only
the printed pair is misleading. No source was changed for a diagnostics string in an increment whose rule is
"no production source change outside the defect".

### (e) The claim path is reachable, and a grep of the dispatcher alone says the opposite

`Opcodes.cs:633` `eServer_NEW_ATTENDANCE_RECV_REWARD_REQ = 771` has **no `case`** in the lobby switch
(`ClientConnection.cs`, checked: the only attendance cases are `:1810`, `:1813`, `:1816`). Reading the
dispatcher alone makes `AttendanceHandle.Handle_NewAttendanceReward` (`:59`) look like dead code. It is not:
`ClientConnection.cs:1822 default:` → `:1823` `PackedAckMap.TrySendEmptyAck(this, num, …)` →
`PackedAckMap.cs:254` tests that exact opcode → `:257` calls the handler. Because `:436` re-bases `num` on the
**resolved logical** number before the switch, the branch fires precisely when RX 561→771 translates — which
the walk already keeps. Checks C16, C17, C18, C19.

An earlier draft of this work asserted the opposite ("the claim handler is dispatched nowhere") and was
corrected by a tree-wide search. The correction is now a test rather than a note: C16 fails if those two lines
ever stop being three lines apart.

### (f) What still stops the claim — gap 1: the schedule file, and nobody writes it

`AttendanceHandle.cs:83-89` builds `Logs/script/attendancerenewal/essennewattendancereward.txt` under the
executable's directory, and if it is absent logs `NewAttendance schedule missing: <path>` and refuses. In this
deployment `bin/Logs/script` **does not exist** (`bin/Logs/` contains `Agent`, `CMA`, `LBS`, `Relay`, `Room`).
Across the whole repository, `AttendanceHandle.cs:83` is the *only* line that names `Logs\script` — there is no
generator, no importer and no scheduled writer in the shipped source (the suite prints this as OBSERVATION C25
rather than asserting it, so it turns green→informational when the owner finally supplies the file). The other
two places in the tree that mention the path are the test itself and `md/15555.md`, where it is the same two
lines of this same handler — i.e. no alternative implementation with a different source of truth exists in the
repository.

The file's required shape is readable from the parser without guessing: comma-split, first field a
`yyyy-MM-dd` date, `fields[rewardType]` (so index 1 for basic, index 2 for premium) holding a reward-group id,
and the first matching line wins. Note what that indexing implies and is labelled as an inference, not a
measurement: index 1 and index 2 line up with `essennewattendancereward`'s column order
(`fdDateTime`, `fdBasicRewardID`, `fdPremiumRewardID` — starter DDL at `:4191`), so the file looks like a daily
export of that table's first three columns. No value from it was written into any source file.

### (g) What still stops the claim — gap 2: the shipped reward configuration has expired

Even with the file present, the dates decide it. `:93` matches **today's** `yyyy-MM-dd`; the starter table's
245 rows run `2026-03-01 … 2026-10-31` — contiguous daily, ending 15 days before this report was written.
Today's date therefore matches no row, `groupId` stays 0 and `:98` returns false: the client gets the failure
ack (`:69`) and the server logs nothing at all, because that branch is silent. And the first ten days of that
window were already unclaimable by construction — every reward id in `2026-03-01 … 2026-03-10` is 0.

The chain *behind* the group ids is sound, which is worth saying because it is the part that does not need
replacing: for the ids the schedule does reference, `essenrewardgroupdetail` has rows with
`fdRewardType = 100`, the only type `:112` accepts, so a current-dated schedule would resolve to real items
rather than dying at the lookup. Task 14 §2 P4 says "Do not guess the newer reward schedule or invent reward
values", and §1 says "Do not invent missing protocol mappings" — so no date, no group id and no item id was
added anywhere. This is documented as missing configuration, which is exactly the instruction's fallback.

### (h) Two of P4's "expected" items were already implemented

* **Cannot claim twice for the same day.** `:169-171` puts `(fdUserNum, fdClaimDate, fdRewardType)` under a
  `PRIMARY KEY`, and `:155-158` catches MySQL error 1062 and returns false, which `:69` turns into the failure
  ack. Enforcement is server-side uniqueness, not a client-observable flag, and not a read-then-write check
  that could race.
* **No partially applied claim.** `:121` opens a transaction; the insert (`:124-130`) and every item grant
  (`:134-141`, `usp_giveItemByDescNum`) run inside it; a non-zero `ret` throws (`:142-143`); `:146` commits and
  `:149-153` rolls back and rethrows. Check C23.

### (i) Daily reset and time zones: the measured answer is "server-local, and no conversion exists"

Three time reads exist in the whole file — `:37`, `:38` (`new DateTime(DateTime.Today.Year, DateTime.Today.Month, 1)`
and `.AddMonths(1)`) and `:82` (`DateTime today = DateTime.Today;`). `AttendanceHandle.cs` contains **no**
`TimeZone`, `TimeZoneInfo` or `UtcNow` token at all (check C24), and the claim reply carries no day computed by
the server — the panel's dates come back from `fdClaimDate` rows exactly as stored (`:42-46`, then
`NewAttendanceGetUserInfoAck.cs:18`). So:

* the reset boundary is the **operating-system local time of the machine running AgentServer** — for a
  Thailand-hosted deployment in the owner's window, that is UTC+7 and the panel flips at 00:00 Thai time;
* the month view is that same local month, first day to `AddMonths(1)`;
* if the server's OS zone were ever UTC while clients expect a 00:00 +07 reset, the two would disagree — and
  nothing in the code pins which zone is intended. The legacy system's own windows in
  `settingattendanceschedule` are stored as plain `datetime` values to 2099, which cannot settle it either.

This increment **changed no clock handling.** Making the panel "follow intended server time" requires the
owner to state which clock is intended; picking one from here would be the guess P4 forbids. Recorded as
blocker C-3.

### (j) "Still uses an older version" — the sentence is about a second, working system

`R187237OpcodeTable.cs:726-729` defines the 2021-era check-in as **identity** rows
(`2298,2298 / 2299,2299 / 2300,2300 / 2301,2301`), so no mapping is needed for them and none can break them.
The corpus shows them completing:

| direction | wire | logical | map | len | connections |
|---|---|---|---|---|---|
| `C->S` | 2298 | 2298 | no (identity) | 3 | 22 |
| `S->C` | 2299 | 2299 | no (identity) | 164 | 22 |
| `C->S` | 2300 | 2300 | no (identity) | 7 | 1 |
| `S->C` | 2301 | 2301 | no (identity) | 18 | 1 |

That is a working request/reply round trip for the *old* panel in the same sessions where the *new* panel got
a misaddressed answer. `Opcodes.cs:614-617` and `ClientConnection.cs:1813/:1816` show both systems cased side
by side, and their reward configuration tables are populated with windows to 2099 (§3). So the observable
"older version" is over-determined: the old panel answers, the new panel's number was wrong, and the new
panel's data expired. This increment fixed the middle one, which is the only one that was a code defect.

### (k) A newer reference implementation exists and was deliberately not adopted

`csv/R187506/trgame_opcode.csv` names the same four packets on different wires:
`:1090` `1099 GET_USER_INFO_REQ`, `:806` `813 GET_USER_INFO_ACK`, `:335` `338 RECV_REWARD_REQ`,
`:1039` `1048 RECV_REWARD_ACK`, while the R187237 CSV gives 1615 / 1731 / 561 / 207. No pair was taken from
that numbering: R187237 is the only active target (Task 14 §1), the R187506 CSV directory is not part of the
shipped mapping evidence and is never staged, and the two builds' legacy attendance rows (2298–2301) are
identical — which is a useful control: the *renamed* packets are exactly the ones that broke, the *unchanged*
ones are exactly the ones that did not.

## 5. Files changed

| file | change | production? |
|---|---|---|
| `AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs` | **one TX demand row added**: `new KeyValuePair<ushort, ushort>(197, 1731)` with the comment block recording the register evidence, the displaced rival and the four measurements that say the eviction is free. `DemandedTxPairs` 5 → 6 | **yes** |
| `AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs` (same increment, other priority) | `RX 1967 -> 1955` (per-item attributes) was written by the 14.1 follow-on in this same lobby-systems increment, not by 14.4; `DemandedRxPairs` 2 → 3. Listed so §7's counts are not misattributed | yes |
| `tools/gen_task14_3_4_census.js` | four claim-side context rows added (561 / 771 / 579 / 207) so "no demand was needed for the claim" is a measurement rather than an omission | no |
| `reports/Task14/evidence/Task14_3_4_lobby_systems_census.tsv` | regenerated by the tool: 38 → **42 subjects**, new `input_sha256` header. Never hand-edited | no |
| `tools/tests/Task14LobbySystemsAcceptance.cs` | new section `C(3)` (checks C16–C24) + OBSERVATION C25 + the claim-side census checks; check count 96 → **105** | no |
| `tools/run_task14_3_4_acceptance.sh` | unchanged in this increment (its step 0/0b re-render and re-measure already covered the check-in demand) | no |
| `farm / park` | no file was changed for 14.3 — see `Task14_3_Farm_Recovery.md` | — |

No handler, no dispatcher, no packet class, no resolver, no SQL string, no configuration file and no database
object was modified. In particular: the fix is one table row, not new code paths — the behaviour being
repaired already existed and was only ever misaddressed.

## 6. Exact implementation details

* **Why a demand row and not a manifest edit.** `R187237OpcodeTable.cs:581` is generated from the client's own
  opcode table; the defect was never the manifest, it was which of two mutually exclusive TX pairs the walk
  keeps. Demanding a pair is the mechanism the shipped table already provides for exactly this: it seeds the
  pair before the walk so the chain guard resolves in the demanded pair's favour, and records the eviction in
  the row's own comment.
* **The seeding is direction-correct.** For TX the key is the **logical** number and the value is the **wire**,
  so the row is `(197, 1731)` — logical 197 → wire 1731. Written the other way round it would be a pair keyed
  on a wire the server never emits, and the walk would silently keep something that never fires.
* **One writer, so one packet moves.** `NewAttendanceGetUserInfoAck.cs:13` is the only site in the tree that
  writes logical 197 (counted across the source tree by check C06). After the demand, "logical 197" means the
  check-in panel reply and nothing else.
* **The eviction is asserted, not narrated.** C09 pins the rival's manifest row `(197, 2021)`; C10 asserts
  `TX 2021 -> 197` is *absent* from the compiled table; C13 asserts `Tx.Resolve(197) = 1731` with
  `mappingApplied = true`; C15 asserts `Tx.Resolve(2021) = 2021` with `mappingApplied = false`. A future edit
  that quietly restored the old pair would fail four checks, not one.
* **The claim was left alone on purpose.** RX 561→771 and TX 579→207 are already kept by the walk and are in
  neither demand list (C19); the census then measures all four claim numbers as **0 rows** (E21). Writing a
  demand for a pair the walk already keeps would change the table for no reason and would cost an eviction.
* **Rival derivation is by replay, not by hand.** The census calls the same `build()` as the shipped generator
  and diffs kept-state, so it cannot disagree with the code about what the demand cost. Step 0b of the runner
  re-measures it (`cost=1` for each accepted demand) and fails with `COST DRIFT` if the numbers ever change.
* **Nothing reward-shaped is hard-coded.** C20/C21 assert the *dependence* on the schedule file and on
  `essenrewardgroupdetail` without asserting a single value, and the runner deliberately does not assert
  whether the file exists (it prints OBSERVATION C25) — a suite that goes red the day the owner supplies real
  configuration would be a trap, not a test.

## 7. Opcode changes

| set | before this increment | after |
|---|---|---|
| `ApprovedRxEntries` / `ApprovedTxEntries` (the owner's authorization record) | 5 / 3 | **5 / 3** — untouched (C11, A12) |
| `DemandedRxPairs` | 2 | 3 (the added row is the 14.1 item-attribute demand) |
| `DemandedTxPairs` | 5 | **6 — `TX 197 -> 1731` is this increment's only opcode change** |
| broad table kept populations | RX 470 / TX 470 | RX 470 / TX 470 (A14) |
| broad table excluded | RX 165 / TX 164 | RX 165 / TX 164 (A15) |
| `EnableBroadSystemMappings` | `true` in `bin/settings.ini:52`; `false` as the compiled default (`Conf.cs:234`) | unchanged (F01, F02) |
| descriptor-permitted set | 8 | 8 (F03: with the broad flag off, the resolver still holds only the owner's 5 RX pairs) |

Net routing change, in one line each:

* `eServer_NEW_ATTENDANCE_GET_USER_INFO_ACK`: logical 197 → **wire 1731** (was: untranslated, wire 197).
* `eServer_GET_SERVERSETTING_INFO_CHANGED_ACK`: logical 2021 → **untranslated** (was: wire 197). No traffic on
  either number, and all five of its constructions are actor messages (§4c).
* Inbound 197 is **unchanged**: it is a key for `197 -> 2021` in the RX direction and stays kept (A05).

## 8. Database changes proposed

**None.** No `INSERT`, `UPDATE`, `DELETE`, `ALTER`, `CREATE` or migration was executed, proposed as a patch, or
asked for. No table or column name was invented: every name in §3 was read from the shipped SQL text or from
the handler's own SQL string. No live database was opened.

Two disclosures, because Task 14 §4 makes any schema touch the owner's decision to know about:

1. **Pre-existing, unchanged legacy behaviour.** `AttendanceHandle.cs:166-173` (`EnsureNewAttendanceTable`)
   issues `CREATE TABLE IF NOT EXISTS usernewattendanceclaim …` at runtime, from a method that is in the
   initial commit. This increment changed no SQL and did not run it. What matters is that the runtime DDL and
   the starter DDL (`:12532`) **agree**: same three columns, same `PRIMARY KEY (fdUserNum, fdClaimDate,
   fdRewardType)`, same engine — so on a deployment built from `tr_game_db_starter_20261012.sql` the statement
   is a no-op, and the claim path needs no schema work. If the live database *lacks* that table, the statement
   would create it on the first check-in request; that is the shipped design, not a change made here.
2. **The claim blocker needs data, not schema.** Supplying a current reward schedule means either (a) placing
   the flat file where `:83` looks, or (b) deciding that `AttendanceHandle` should read `essennewattendancereward`
   directly instead. (b) is a *code* change with a real question attached — which date, which columns, and what
   happens to days whose ids are 0 — and the schedule rows the repository ships expire on 2026-10-31, so a
   current-dated source has to come from the owner either way. Neither was done speculatively.

## 9. Build result

```
$ "…/MSBuild/Current/Bin/MSBuild.exe" TR_SERVER.sln -t:Rebuild -p:Configuration=Release -v:m -nologo
exit=0    0 error lines    123 warning lines
  RoomServer -> D:\TRTH_SERVER_20261028-main\bin\RoomServer.exe
  TRServerSetup -> D:\TRTH_SERVER_20261028-main\bin\TRServerSetup.exe
```

Log `%TEMP%/task14_3_4_rebuild.log`. The binary is newer than the source it was built from
(`bin/AgentServer.exe` 03:43:39 vs `BroadTestMappingSet.cs` 02:44:26 +07:00), so the shipped `bin/` really
contains the demand row this report describes, and `tasklist` showed no `AgentServer.exe` / `RoomServer.exe`
running at build time — nothing was replaced under a live process. The 123 warning lines are the pre-existing
field-usage / obsolete-API set, by code: CS0169 ×55, CS0414 ×24, CS0649 ×21, CS0219 ×9, CS0618 ×6, CS0660 ×4,
CS0661 ×4. No source was edited to silence any of them and none was introduced.

Compilation is not the test: 14.4 is one table row, so the meaningful checks are in §10.

## 10. Automated test results

`bash tools/run_task14_3_4_acceptance.sh` → **`TASK 14.3/14.4 LOBBY SYSTEMS ACCEPTANCE PASSED (105 checks)`**,
exit 0 (log `%TEMP%/task14_3_4_rerun.log`). Per section: A 16, B 14, **C 24**, D 22, E 21, F 8. Runner step 0
re-renders the census and demands byte-identity; step 0b re-measures the displacement costs; step 1 compiles
the suite against the shipped table (`node tools/approved_activation_set.js --flags`).

The check-in checks, and what each one would catch:

| check | what it proves | fails if |
|---|---|---|
| C01–C03 | `ClientConnection.cs:1810-1811` dispatches the request, and the cased alias is the same value as `eServer_NEW_ATTENDANCE_GET_USER_INFO_REQ` | the case moves, or the alias is de-duplicated without updating the route |
| C04, C05 | the handler exists and reads the player's claim rows out of the database | a constant is introduced where the data belongs |
| C06, C07 | `NewAttendanceGetUserInfoAck.cs:13` is the tree's **only** writer of logical 197, and the body is result + count + per-claim records | another system starts sharing 197 — i.e. this demand stops being a one-packet change |
| C08 | the shipped handler opens with `CREATE TABLE IF NOT EXISTS usernewattendanceclaim`, disclosed as pre-existing legacy code | the SQL changes without the disclosure changing |
| C09–C12 | the rival is `(197, 2021)`; its pair is gone from the compiled table; its packet class is real; all 5 of its constructions are `.Tell` actor messages | the eviction silently reverses, or someone wires `ServerSettingChange` to a socket and the loss becomes real |
| C13 | `Tx.Resolve(197) = 1731`, `mappingApplied = True` — built from a `ProtocolProfile` the way a live connection builds it | the demand stops seeding (this is the fix itself) |
| C14, C15 | `Rx.Resolve(1615) = 273` unchanged; `Tx.Resolve(2021) = 2021` now untranslated | the request half regresses, or a second demand collides with this one |
| C16–C18 | the claim **is** dispatched, via `PackedAckMap.cs:254` → `:257` from the `default:` fallthrough on the resolved logical number, and the lobby switch has no case for 771 | the inherited false claim comes back — a dispatcher-only reading of the claim path |
| C19 | RX 561→771 and TX 579→207 are kept by the walk and are in neither demand list | someone writes a redundant demand and pays an eviction for nothing |
| C20, C21 | the group id comes only from `Logs/script/attendancerenewal/essennewattendancereward.txt` and the items only from `essenrewardgroupdetail`; a zero/unknown group refuses the claim | a reward value is hard-coded — precisely what P4 forbids |
| C22, C23 | duplicate-claim prevention is the `PRIMARY KEY` + error 1062, and the insert and grants share one rollback-capable transaction | the guarantee stops being server-side |
| C24 | reset is `DateTime.Today` + `AddMonths(1)` with **no** `TimeZone`/`UtcNow` token anywhere in the file | clock handling changes without this report changing |
| C25 | *printed, not asserted*: whether the schedule file / `Logs/script` exist in `bin/` | — (deliberately informational) |
| E11, E12, E14 | measured from the census: the reply left on 197 in 22 connections at `len=10`; wire 1731 carried nothing; the request half was already translating | the artifact stops matching the corpus |
| E13 | the displaced rival is empty on every one of its numbers, both directions | the eviction stops being free |
| E21 | all four claim numbers carry **0 rows** | a future capture shows the claim being attempted, at which point C19's "no demand needed" must be re-read against real traffic |
| F01–F08 | the deployed ini still selects the broad table, the compiled default is still off, the demands are 3 RX + 6 TX literal rows, the census carries no account identifier across 42 subjects, and every `csv_name_at_wire` cell is an opcode name or `?` | a demand becomes an activation, the authorized record is edited, or the artifact leaks an identifier |

**Verification level (Task 14 §6 — not promoted):** compiled code + retained-register measurement. This suite
proves the reply is now addressed correctly and that the cost of doing so is one pair that never carried
traffic. It does **not** prove the check-in panel renders, that the correct day shows, or that a claim can be
made. Those are levels the owner's live session owns (§12).

## 11. Regression results

Full delivery sweep, `bash tools/run_task14_1_sweep.sh`, log
`%TEMP%/task14_1_final_sweep.log` (that runner owns the transcript path — `tools/run_task14_1_sweep.sh:17`, so
every sweep in this campaign writes there rather than to a per-increment file). It was executed **after** the
03:43 rebuild this report's §9 describes, so every table in §10 and every figure in §4 describe binaries the
sweep then judged. **42 runner verdicts: 37 `RESULT PASS`, 3 `RESULT FAIL`, 2 `RESULT SKIPPED`.**

* `run_task14_3_4_acceptance.sh` PASS — the 105 checks above, inside the sweep.
* `run_task14_1_acceptance.sh` PASS (69 checks), `run_task14_2_acceptance.sh` PASS (117 checks, its section G
  now judging the same demands against the newer 4,226-row register), `run_rx_acceptance.sh`,
  `run_tx_collision_proof.sh`, `run_protocol_surface_acceptance.sh`, all `run_increment7/8/9*/10…25` suites and
  the `9I/9J` redaction mutation controls: PASS.
* The two SKIPPED lines are correct and are not counted as green:
  `tools/run_increment22_mutation_controls.sh` — **not run, at the owner's standing instruction** (`T13-22`) —
  and `tools/run_task14_1_sweep.sh` itself (running itself would recurse).
* The three FAILs are historical reproduction instruments refusing an armed tree, each by design, quoted from
  the transcript rather than paraphrased:
  `run_increment22_scratch_dryrun.sh` — `PREFLIGHT FAILED: expected 2 empty approval lists in
  AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs, found 0.`;
  `run_increment24_scratch_dryrun.sh` — `REFUSING to re-render
  reports/Task12/Task13/Task13_Increment24_ScratchActivationDryRun.md: that record describes the state
  "ARMED_APPROVED — armed rx=4 tx=2 gates=on/on permitted=6" but this tree is in the state
  "ARMED_APPROVED — armed rx=5 tx=3 gates=on/on permitted=8"`;
  `run_increment24_validation.sh` — the same reason, its artifact being the record of a DORMANT tree.
  None is a regression: they are the preservation guards working, and `run_increment25_*` covers the same rules
  against the current state.

One population changed *inside* the sweep rather than in the source: `run_increment25_validation.sh` re-renders
its own `Task13_Increment25_Validation.md`, so that file's tree line moved from `abc7e2b` to `d8c2695`. It is
machine output from the runner, was not hand-edited here, and its verdict (`ARMED_APPROVED`, 9 PASS / 1 FINDING
/ 0 FAIL) is unchanged — the owner's RX 5 + TX 3 is still what the shipped bytes say.

No existing test was relaxed, edited or deleted to obtain these results, and no register, report or tool from
Task 12/13 was overwritten.

## 12. Live test status

**Not performed by this session, and not substituted.** No client was automated, no account was entered or
manipulated, no credential was requested, handled or recorded, and `bin/AgentServer.exe` was not launched —
Task 14 §3 Phase E reserves launching it for the owner, and level-6 rendering evidence is not obtainable from
here. What the owner's previous session contributed is the corpus §4 measures (the 22 request/answer pairs on
1615 / 197 and the 21,553-line retry storm).

Concise procedure for the next owner session. The binary is already rebuilt with the fix; no setting needs
changing.

1. Start `bin/AgentServer.exe` from its GUI. Leave `EnableBroadSystemMappings` as deployed (`true`).
2. Log in one existing character and note the time to the second — every later claim in this report is keyed
   to that timestamp.
3. Open the daily check-in panel. **Expected now:** the answer arrives on wire 1731 and the panel at least
   populates (the claim list may legitimately be empty for a fresh month). **Expected if still broken:** the
   request/answer storm from §4b repeats — that would mean the defect is not the addressing, and the log for
   that boot is the evidence either way.
4. Check the day: with no rows in `usernewattendanceclaim`, nothing should be marked claimed. Confirming that
   is P4's "correct day displayed" test.
5. Try one claim (basic, then again to test double-claim). **Expected today: it fails** — and for the recorded
   reason: `NewAttendance schedule missing` at Error level, or no line matching today's date once the file
   exists. A silent failure with no such line would be a new finding, so note which occurred.
6. Also open the *old* check-in panel once, to keep the legacy round trip under observation (2298/2299 must
   keep working — §4j).
7. Return to Lobby, confirm it is still usable, and specifically confirm the **server-setting** behaviour the
   displaced rival belongs to is unchanged (§4c says it never reached a socket; the owner's eye is the second
   half of that proof).
8. Stop the server. Keep `bin/Logs/Agent/opcodes_seen.tsv` plus that boot's `Info`/`Warning`/`Error` logs, and
   delete nothing under `bin/Logs`. The `raw=1615` warning count before and after is the single best measure
   of whether this increment did what it says.

Redaction stays fail-closed as shipped (schema v4, `mapping_applied`, 256-byte body cap); no capture setting
was changed for this increment, and `ProtocolCaptureFullBody` was not enabled.

## 13. Remaining blockers

| # | blocker | who clears it | what it takes |
|---|---|---|---|
| C-1 | **The reward schedule does not exist where the code looks.** `AttendanceHandle.cs:83` wants `Logs/script/attendancerenewal/essennewattendancereward.txt`; `bin/Logs/script` does not exist and no shipped source writes that path | owner data, or an owner decision about the code | either supply the file in the shape §4f derives from the parser, or decide that the handler should query `essennewattendancereward` directly. Nothing here can pick the contents: Task 14 §2 P4 forbids guessing the schedule and §1 forbids inventing values |
| C-2 | **The configuration the repository ships is expired.** The starter `essennewattendancereward` rows are a contiguous daily window `2026-03-01 … 2026-10-31`, ending 15 days before this report, and its first ten days carry zero reward ids | owner (newer reward definitions) | a current-dated schedule from whoever owns the live service configuration. Until then the claim branch returns false at `:98` **silently** — the only log line on that path is the missing-file one. A short `Log.Information` on the no-matching-date branch would make C-1/C-2 distinguishable in one line of a boot log, and is offered, not applied |
| C-3 | **Intended reset time zone is unstated.** Reset is server-local `DateTime.Today` with no conversion anywhere (§4i); the deployment's OS zone is not pinned by any file this task may read | owner statement | one sentence: which clock should flip the day. If it is not the server's local zone, the fix is a conversion at `:37-38` and `:82` plus a decision about rows already written — and the second half touches per-player state, so it needs authorization under §4 |
| C-4 | **Client-visible rendering is unverified** (P4 separation 5). Wire 1731 carried 0 rows in the corpus because the demand shipped after the capture | owner live test (§12) | the panel screenshot / a capture showing `S->C 1731 map=yes`. Without it 14.4 stays "repaired in compiled code, cost measured, not yet seen working" |
| C-5 | **Body-shape depth was not chased.** Both new ACK numbers carry the CSV hint `b4` (`csv:206`, `csv:1720`) and the shipped bodies begin with a 4-byte result, which is consistent — but nothing here proves the client accepts the trailing fields, and the stale doc-comment on `NewAttendanceRecvRewardAck.cs:7` still says "Wire 943" for a packet the manifest puts on 207 | only visible if C-4 shows a partial render | a body-level comparison from a live session. No production source was edited to silence a comment, and no byte-level claim is made anywhere in this report |
| C-6 | **`ServerSettingChange` is now untranslated by design** (§4c). It reaches no socket today, so this is not a functional loss — but if anyone ever sends it to a connection, it will leave on wire 2021 while the client calls 2021 `eServer_FATIGUE_RECV` (`csv:2007`), which is the same class of misdispatch this increment just removed from the check-in path | future implementer | the pair `TX 2021 -> ?` needs a real client-side answer, not a guess. Recorded so the eviction is not read as "harmless forever" |
