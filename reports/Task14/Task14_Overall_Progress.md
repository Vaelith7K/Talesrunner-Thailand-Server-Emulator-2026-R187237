# Task 14 — Overall Progress

Living status document for **TalesRunner Server Emulator — Task 14 / Legacy System Recovery &
R187237 Compatibility**. One section per §7 requirement. Updated at the end of every increment; the
per-priority detail lives in `Task14_<n>_*_Recovery.md` in this directory.

Measured state at the time of writing: branch `master`, HEAD `e8db74a` (the Task 14.3/14.4 production commit —
two demand rows, the census generator, the lobby-systems suite and its runner), with these reports and their
evidence landing in the commit immediately after this document. Release was rebuilt
2026-11-15 **03:43** (exit 0), all six `bin/*.exe` carry that timestamp, and `tasklist` reports no
AgentServer / RoomServer / LoadBalanceServer / RelayServer / CommunityAgentServer process — so no second instance
is waiting to be duplicated, and **no boot of the 03:43 binaries has happened yet**. That last clause matters
more than usual this increment: the register's newest row is `2026-11-14T19:23:11.600Z` (local 02:23), so every
capture below describes the **01:46** binaries, and the two demands written in this increment
(`RX 1967→1955`, `TX 197→1731`) are therefore not yet observable in it.

---

## 1. Current priority

**Task 14.5 — Events (P5).** Task 14 §2 says P5 "begins only after the four issues above are resolved and
tested", and §6 orders the work 14.1→14.5. Where the four now stand, in one line each: **14.1** and **14.2** are
shipped and, since the owner's 02:15:20 session, **seen firing at runtime** (see the 14.2 addendum §14 — the
bag reply left on 1438 and a purchase answer left on 157); **14.3** is closed as a *measured refusal* — taking
the farm request's number would evict two pairs that are translating in 22 of the 31 captured connections
today, and the client's two park numbers have no server-side counterpart at all
([`Task14_3_Farm_Recovery.md`](Task14_3_Farm_Recovery.md), blockers B-1 and B-3); **14.4** is shipped to the
limit the data allows — one reply wire repaired, the rest blocked on reward configuration the owner must supply
([`Task14_4_DailyCheckin_Recovery.md`](Task14_4_DailyCheckin_Recovery.md)).

So 14.5 starts, and the one piece of work that raises the ceiling on *all* of them is **`CAPTURE-1`** (task
#201): bodies do not survive a session, so every "what does the client actually receive" question stays a
length inference. Both are independent of owner authorization and neither waits on the other.

Sequence now: **14.5 events → `CAPTURE-1`**, with the owner-gated items in §5 and §8 running alongside when the
owner is at a keyboard. Task 14 §1's constraints apply to 14.5 unchanged — no invented mappings, no mock
systems, no activation of opcodes that were never asked for.

## 2. Completed

| Item | What shipped | Highest evidence level reached |
|---|---|---|
| **14.1 — bag / wardrobe path** | The configuration-selected broad test table now holds the pair the client's own bag request needs (`RX 810→80`, [BroadTestMappingSet.cs:61](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L61)) and the pair its reply needs (`TX 1435→1438`, [:104](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L104)), each taken before the manifest walk with its capture citation and the rival it displaced named in the source. No handler, serializer, stored procedure or DB record changed. | **4 Release build + 5 authorized runtime startup + 5 runtime-observed.** In the owner's 02:15:20 session the bag request was captured *translated* (`C->S 810` → logical 80, 1 frame, `mapping_applied=yes`) and its reply left on `S->C 1438` with the 1129-byte body the census measures. **Still not 6**: no owner report that the wardrobe rendered. |
| **14.2 — shop / purchase path** | Five more demanded pairs, each chosen only after a census measured the 66 shop-named manifest rows against the 29-connection register: the buy request itself (`RX 1789→142`, `SHOP_BUY_PRODUCTS_TOGETHER_REQ`, [:77](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L77)) and the four replies the owner reports missing — category [:119](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L119), cash check [:125](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L125), wish list [:132](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L132), combination-shop use info [:139](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L139). The purchase *answer* pair (`TX 656→157`) needed no demand — the walk already keeps it. `ShopHandle`, its currency checks and both procedures are untouched, **14 shop-named pairs were deliberately
not demanded** — 22 carry traffic and the walk already keeps both their sides, 32 carry no observation on any
side, 6 are identity rows, and the 1117 entry-system stub is recorded **NOT IMPLEMENTED** (its reason is the only
one pinned in source, checks C08-C10; the grouping is a measurement, reproducible from the two commands named in
the 14.2 report §6), and §8 of the 14.2 report is **None**. | **4 + 5, and the §12 question is now partly answered by capture**: the 01:46 binaries *were* booted (the owner's 02:15:20 session), `C->S 1789` was seen translated to 142, and **`S->C 157` carries 1 row of 87 B** where the frozen corpus had 0 — 87 is `23 + 64n` at n = 1, i.e. `ShopBuyItem_ACK` with one item in the OK list, not the 6-byte `ShopBuyItemFail_New` (the arithmetic and its limits are in the 14.2 report's new §14). **Not 6 and not 7**: no body was captured, so the item, the price and the currency effect are unknown, and the three `ShopBuyItem_ACK` call sites cannot be separated by length alone. Steps 7–11 and 13 of P2 remain unmeasured in substance behind `BODY-1`. |
| **14.3 — Farm / Public Park** | **A measured refusal, with one demand shipped for a different system.** No farm or park pair was taken: `RX 1192→1122` would evict `RX 1614→1192` (combination-shop item detail, translating on 22 of the 31 captured connections) and `RX 1122→455` (competition-event player count, same 22), and would additionally throw the `OpcodeRxResolver` chain invariant — measured by replaying the shipped walk with the farm pair seeded, not argued. The client's `1222 PARK_ROOM_LIST_REQ` / `1455 MAKE_PARK_ROOM_REQ` have no server-side counterpart and no manifest row at 1455, so there is nothing to demand. What *was* written in this increment is the unrelated per-item-attribute request the same census found dying in the catch-all (`RX 1967→1955`, [:94](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L94)). No handler, table, procedure or `FarmProtocol` sub-command was invented. | **4 + register-derived measurement**, reported as a refusal. **Levels 6–7 not reached and not claimed**: the farm entry flow has never reached stage 2 with this client, and §13's B-2/B-3/B-4 say what would be needed. |
| **14.4 — Daily Check-in** | One row: **`TX 197 → 1731`** ([:156](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L156)) — the attendance answer was leaving on the legacy number 197, which the R187237 client calls `GET_SERVERSETTING_INFO_CHANGED_ACK`, and now leaves on the wire its own CSV names `NEW_ATTENDANCE_GET_USER_INFO_ACK`. Everything else P4 asks about turned out to be **already implemented or blocked by data**: the claim path is reachable (via `PackedAckMap`, not a switch case — an earlier draft of this increment said it was dead, and check C16 now pins the correction), duplicate-claim prevention is the `PRIMARY KEY` + MySQL 1062 path, the claim and its item grants share one transaction with a rollback, and the reset is `DateTime.Today` with no timezone handling anywhere in the handler. **No reward value, group id, schedule date or table was invented**; `§8` of the 14.4 report is **None**. | **4 + compiled-code + register-derived measurement.** **Not 5**: this demand shipped *after* the 02:15:20 boot, and the register's last row (19:23:11Z) predates the 03:43 binaries, so wire 1731 still carries **0 rows**. **Not 6**: the panel's rendering, the day shown and whether a claim lands are the owner's to observe — and two data gaps (the missing `Logs/script/attendancerenewal` file and a shipped reward schedule that expired 2026-10-31) mean the answer may legitimately be an empty list even once the wire is right. |
| Task 14 evidence artifacts | `reports/Task14/evidence/Task14_1_inventory_stored_procedures.sql` — the four inventory procedures verbatim from the owner's schema dump, via `tools/gen_task14_1_proc_evidence.js`; `Task14_2_shop_wire_census.tsv` — 46 register-derived rows from the frozen 4,031-row / 29-connection corpus, via `tools/gen_task14_2_shop_census.js`; **the same generator's second output** `Task14_2_shop_wire_census_post_activation.tsv` over the current **4,226-row / 31-connection** register (sha256 `8d55d572aca4…`), which is what §14 of the 14.2 report reads; and `Task14_3_4_lobby_systems_census.tsv` — 42 subjects covering item attributes, the check-in round trip and all eleven farm pairs, via `tools/gen_task14_3_4_census.js`. Every header pins its input sha256, row count, connection count and span. | Reproducible from the dump / register; read-only, no account identifier. The `.sql` is **procedure definitions only, no table data and no credentials** (11 781 bytes; its header pins the dump's sha256 and the line each procedure was read from) — that is why it is committed while `database/` stays excluded by [.gitignore:64](file:///D:/TRTH_SERVER_20261028-main/.gitignore#L64) for being a 104 MB install input *with table data*, and why `tools/run_task14_1_acceptance.sh` can still read it: the file is the input to 14.1's stored-procedure checks, so leaving it out would ship a suite that is red on a fresh clone. Nothing from it was ever executed. |
| Task 14 acceptance suites | `tools/tests/Task14InventoryRoutingAcceptance.cs` + `tools/run_task14_1_acceptance.sh` (**69 checks**), the shop suite + `tools/run_task14_2_acceptance.sh` (**117 checks**, A 23 / B 16 / C 10 / D 14 / E 27 / F 11 / **G 16 new**), and `tools/tests/Task14LobbySystemsAcceptance.cs` + `tools/run_task14_3_4_acceptance.sh` (**105 checks**, A 16 / B 14 / C 24 / D 22 / E 21 / F 8) — sections A–F judging the shipped resolvers, profile factory and broad walk as the live connection would, and reading the login-only code (dispatch, `ItemHandle`, `ShopHandle`, `AttendanceHandle`, `PackedAckMap`, the shims, the serializers, `PacketWriter`) and the stored-procedure text as **text**, so a rename or a widened field turns a line red. **Section G is a different kind of section**: it re-runs the same generator over the newer register and refuses to let the demands be described as untested now that they are observed. All three runners supply the authorization flags the C# controls need. | **All three PASS against the 03:43 binaries** in the final sweep, each with its own printed NOTE stating what it does *not* prove. |
| Two preserved guards repaired, not relaxed | increment-8 **T12** (evidence-widening) now names *both* shipped mapping sources and derives them from source, pinned to the compiled table's 470/470/165/164; increment-8 **T15** (capture bound) now states Task 14 §3's actual bounded claim by key **value**. | Green, each new branch proven able to fail in a temp mirror. |
| Three instrument holes closed | the scratch-dryrun runners delete their temp `exe` before compiling; increment-8 case 15 and increment-7 case 9 read `settings.ini` keys by name/value instead of by substring; `tools/explain_broad_mapping_walk.js` became the single require-able replay of the shipped walk so nothing re-implements the chain guard. | Green, plus the substring hole's cause is recorded (a comment at [bin/settings.ini:32](file:///D:/TRTH_SERVER_20261028-main/bin/settings.ini#L32)). |
| Stale mutation controls re-pointed | 5 controls of `tools/run_increment24_mutation_controls.sh` (C06/E02/E03/E04/E06) compared the **Increment 24** dry-run markdown, but the suite's `COMMITTED` pointer moved to the Increment 25 artifact in the previous increment, so the controls had drifted, not the checks. They now live only in `tools/run_increment25_mutation_controls.sh`, where all five bite. | `run_increment24_mutation_controls.sh` **23/23 ok**; `run_increment25_mutation_controls.sh` green. |
| The sweep itself preserved as a runner | `tools/run_task14_1_sweep.sh` executes every `tools/run_*.sh` in the repo, writes `RESULT <verdict> <path>` per runner plus the full transcript to `${TEMP}/task14_1_final_sweep.log`, and skips only itself (recursion) and the owner-excluded runner (SKIPPED). §7's table is its output, not a hand-tally. | Green; re-runnable by the owner. |

## 3. In progress

- **14.3 Farm / Public Park is closed as a refusal, and what is in progress is the decision it hands back.**
  The full trace, the eleven-pair census and the measured cost are in `Task14_3_Farm_Recovery.md`; the short
  version is that the farm request's own number is claimed twice over in the manifest the shipped walk keeps —
  `RX 1614→1192` (combination-shop item detail) and `RX 1122→455` (competition-event player count) — and both
  of those are **translating on 22 of the 31 captured connections today**, so seeding `1192→1122` as a demand
  evicts two working systems and additionally throws the `OpcodeRxResolver` chain invariant. That was replayed
  against the shipped walk, not argued. What remains open is not a Qoder task: it is blocker **B-1** (the
  owner's choice between breaking a working system, moving the shop/competition pairs on evidence the captures
  do not give, or a live capture of the farm panel with the shop disabled) and **B-3** (the client's `1222` /
  `1455` park numbers have no server-side counterpart, and inventing a server enum is what Task 14 §1 forbids).
- **14.4's two data gaps are the same shape as B-1: source cannot supply them.** The reward schedule file
  `bin/Logs/script/attendancerenewal/essennewattendancereward.txt` has **no producer anywhere in the tree** —
  nothing in `AgentServer/` writes it — and the shipped starter configuration's schedule ends **2026-10-31**
  with its first ten days zeroed, so today's date resolves to no group id and `groupId <= 0) return false`
  refuses the claim. Both are recorded in `Task14_4_DailyCheckin_Recovery.md` §13 as owner-supplied data, with
  the parser's own line format quoted so the file can be written correctly, and with **no reward value invented
  here**.
- **The 03:43 binaries have never been booted.** `RX 1967→1955` and `TX 197→1731` are therefore the two shipped
  demands of this campaign that have *no* runtime observation yet — the register's last row is 19:23:11Z and
  that build is 20:43Z-equivalent-later. The next authorized boot answers both the way section G answered 14.1
  and 14.2: `S->C 1731` should stop being 0 rows and `C->S 1955` should stop being 0 rows.
- **14.2 steps 7–11 and 13 — narrowed, but not closed, by the owner's session.** `Handle_BuyItem` has now been
  reached once in the retained corpus (one mapped `C->S 1789` at 19:17:57.485Z, answered 60 ms later by one
  87-byte `S->C 157`), so "never reached" is no longer true. What is still unverified is everything the frame's
  contents would say: the item, the price, the currency deduction, the procedure `ret` codes and what the client
  rendered. Task 14 §2 P2's warning — do not assume the problem is opcodes alone — still holds; the routing
  repair is now observed working, and the *purchase* is still an inference from a length.
- **P5 live session (inherited Task 13 item, task #182).** The owner ran one on 2026-11-15 02:15:20, and its
  capture is the corpus sections E/G and the 14.4 §4 measure. What remains behind it is the *reporting* half:
  nobody but the owner can say what the bag, the shop panel or the check-in panel showed. The written §12
  procedures — bag rendering (14.1), the six-step shop check (14.2), the check-in walk (14.4) and the Lobby
  walk — are still the queue, now with one boot of the 03:43 binaries in front of them.

## 4. Not started

**14.5 Events** has had no reading at all — not a census, not a handler trace, nothing. Task 14 §2 makes it
conditional on the four above being "resolved and tested", and §7's shape for it is the same five separations:
protocol compatibility, server-side logic, persistence, configuration, client-visible response. Its starting
method is the one 14.2 and 14.3/14.4 used — enumerate the manifest rows named for the system, measure both
sides of each against the register, and only then decide whether a number is a defect or simply unexercised —
because 14.3 is precisely the increment where that method *refused* a change the earlier reading had planned
to make.

**14.4 Daily Check-in is no longer an open question, so §4 has nothing left in it but 14.5.** For the record,
the symptom it started from is the one this document used to carry here: the attendance request `C->S 1615`
(`NEW_ATTENDANCE_GET_USER_INFO_REQ`) answered on `S->C 197`, a wire the client CSV names
`GET_SERVERSETTING_INFO_CHANGED_ACK` and the register records with `mapping_applied=no`, while the request's
own logical resolves to **273 `AMBIGUOUS`** because two `Opcodes` members share that value
(`AGENT_OPCODES_ENUM_DUP_VALUE`). The two opcodes took **99.6 % of the rows and 98.9 % of the recorded bytes**
of the rotations measured before the owner's latest session, including **66,163 requests from one connection in
1,157 s = 57.2 requests/s** — a client hammering a question the server answered on the wrong wire. That pair is
now `TX 197→1731`, and the rest of P4 is measured, refused or blocked-on-data in `Task14_4_DailyCheckin_Recovery.md`.

§5 of Task 14 (lineage comparison against the original sources) is **NOT STARTED** and is limited by a fact
recorded once here rather than re-litigated: no earlier-generation server source exists in this repository,
so the lineage reading is confined to this tree's own history, comments and version constants, as Task 14 §5
permits.

## 5. Blockers

| ID | Blocker | Owner | Consequence until cleared |
|---|---|---|---|
| `LIVE-1` | A live Client session driven by the owner (Qoder does not automate the client or touch credentials). | Owner | The 02:15:20 session already moved 14.1 and 14.2 to **runtime-observed routing**; what only another session can still give is level 6 — what the client *rendered* — plus the first observation of the two demands that shipped after it (`RX 1967→1955`, `TX 197→1731`) on a boot of the 03:43 binaries. Hypotheses H2 (single-page bag reply) and H3 (the paged reply echoes the broadened `position`) stay undecided; no P3 verification either. |
| `BODY-1` | The purchase request body layout is **UNKNOWN**: the captured frame is 71 bytes = 2 opcode + **69 body**, and the shipped parser consumes `8 + 56n`, which 69 never is. The client CSV row for 1789 has an empty `Wire` column, so no layout is published either. | Owner's live session (it must *capture* the frame) | Inventing a body is what Task 14 §1 forbids, so `Handle_BuyItem` stays exactly as shipped; steps 7–11 and 13 of P2 are unmeasurable. |
| `CAPTURE-1` | Bodies do not survive a session: the five current-schema rotations span only **19 min 17 s**, and the two attendance opcodes alone generate **1.96 MB/min** (1.98 MB/min for the dump whole), so raising `ProtocolDumpKeepRotations` / `MaxFileBytes` would need gigabytes. | Qoder, as its own increment (task #201) | The 16:14–19:55 frames — including every purchase attempt — are unrecoverable. Needs a per-(direction, opcode) row budget, keeps schema v4 and fail-closed redaction, and needs its own acceptance suite. |
| `ATOM-1` | No atomicity across the items of one purchase: the handler loops the list and opens its own `MySqlConnection` per item ([ShopHandle.cs:93-95](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L93), [:425-436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L425)), no `MySqlTransaction`. | Owner ruling (a transaction wrapper is a reviewed change) | The P2 requirement *"no duplicate purchases or currency deductions"* cannot be answered from source alone; the only guards present are inside the procedures plus the `Duplicate entry` reconciliation at [:466-479](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L466). |
| `REDACT-1` | Account identifiers reach the log unmasked: `grep -rn 'Log\.' AgentServer --include=*.cs \| grep UserID` = **51 lines in 18 files**, 7 already through `CaptureRedactionPolicy.RedactAccount`, **44 not**, 3 of them in the shared catch-all at [LobbyUnhandledHandle.cs:205](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs#L205). | Owner ruling | Recorded, not edited: rerouting a line every system shares is a redaction change, not a shop fix, and belongs to neither 14.2 nor 14.3. |
| `ENTRY-1` | `ENTRY_SYSTEM_SHOP_SCHEDULE_REQ` (C->S 1117, asked by 22 connections, still `mapping_applied=no`) has **no implementation** — only a stub serializer that emits `openFlag = 1` and an end stamp 50 years out. | Owner decision | Deliberately **not demanded**: answering "is the shop scheduled to open" with "open, never closes" is a mock, which Task 14 §1 forbids. Recorded as NOT IMPLEMENTED (stub only). |
| `428-1` | C->S 428 is sent by 22 connections in the current register, the client CSV names no packet at 428, and the manifest has no row whose raw value is 428. | Owner's live session | It is the *logical* of the couple ACK the RX 1789 demand displaced. Recorded, not mapped — inventing a name for an unnamed request is exactly what §1 forbids. |
| `FARM-1` | Wire **1192 is claimed by two systems at once**: the client's farm request arrives on it untranslated (44 rows / 22 connections), while `RX 1614→1192` (combination-shop item detail) and `RX 1122→455` (competition-event player count) are the kept pairs that *use* those numbers and translate on 22 of the 31 connections today. Taking the farm pair evicts both and throws the resolver's chain invariant — measured by replaying the shipped walk, not predicted. | Owner ruling (14.3 B-1) | No farm mapping exists and none was written. The three ways out are the owner's choice: accept a broken shop/competition path, produce capture evidence that the client sends those two on other wires, or capture the farm panel with the shop disabled. |
| `PARK-1` | The client's park numbers `1222 eServer_PARK_ROOM_LIST_REQ` and `1455 eServer_MAKE_PARK_ROOM_REQ` have **no server-side counterpart**: no `Opcodes` member and no manifest row carries 1455 in either position, and 1222's outbound projection belongs to an unrelated wedding system. | A mapping *source*, not a mapping decision (14.3 B-3) | Park cannot be routed at all. Writing a server enum for a number the Agent has never defined is forbidden by §1, so this waits for a newer reference build or the owner's confirmation that the park rides the farm packet. |
| `ATT-1` | `AttendanceHandle.cs:83-89` reads the daily reward schedule from `bin/Logs/script/attendancerenewal/essennewattendancereward.txt`, and **that file does not exist in this deployment** — nor does any producer of it: nothing under `AgentServer/` writes to `Logs/script/attendancerenewal`. | Owner data (14.4 C-1) | The handler logs `NewAttendance schedule missing: {Path}` and refuses the claim. The panel can show state but nothing can be claimed until the owner supplies the file; its line format is quoted from the parser in the 14.4 report, and **no group id was invented to create one**. |
| `ATT-2` | The shipped starter configuration's own schedule (`database/…starter….sql`, read as text, executed never) spans **2026-03-01 … 2026-10-31** with the first ten days zeroed, so for today's date `int.TryParse` yields no group id and `groupId <= 0) return false`. | Owner data (14.4 C-2) | Even with a correctly addressed reply, R187237 has no reward to be given for the current date. Task 14 §2 P4 is explicit — "If newer reward definitions are unavailable, implement only the verified compatible system and document the missing configuration rather than inventing rewards" — and that is what was done. |
| `DB-1` | Reading anything about `usp_getCharacterAvatarItem` beyond its stored text requires executing it, which Task 14 §4 forbids without authorization. | Owner | Row counts and the `fdUsing` filter's real effect are quoted from the procedure body, not measured. |
| `T13-22` | `tools/run_increment22_mutation_controls.sh` is **not run at the owner's instruction**. Its A2/A3/X9 controls still mutate text that no longer exists in the shipped tree (`grep -c` over `git show HEAD:` of the three targets returns 0 for each), so it cannot go green as written. | Owner ruling | Reported as SKIPPED, never as passing. Either the exclusion is lifted so the three controls can be re-pointed and verified, or the runner is retired in favour of the Increment 25 equivalent that already covers the same rules. |
| `INI-1` | `bin/settings.ini` is gitignored, so every deployment switch (both translation gates, the broad-table switch, the capture keys) lives outside version control and is not restored by a checkout. | Owner | A machine rebuild silently returns to compiled defaults — and the compiled default of `EnableBroadSystemMappings` is **false**, so every 14.1/14.2 repair is off until the ini says otherwise. Already recorded as a durability gap in the Task 13 log. |

## 6. Build status

`MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release` → **exit 0**, 0 errors, no new warnings
(123 pre-existing legacy field/enum warnings — CS0169 55, CS0414 24, CS0649 21, CS0219 9, CS0618 6, CS0661 4,
CS0660 4, counted from the full build transcript rather than a tail of it, and **none** in a file this task
touched), **2026-11-15 03:43** (transcript `${TEMP}/task14_3_4_rebuild.log`, 30,674 bytes); all six `bin/*.exe` carry that timestamp
and `tasklist` shows no server process, so nothing is running the old binaries and nothing is waiting to be
duplicated. Nothing below is an observation of those binaries running — **no boot of the 03:43 build has happened**; it is compiled state, read back out by `tools/post_build_gate_probe.ps1`:

- authorized set **RX 5 / TX 3**, gates `EnableRxTranslation=True`, `EnableTxTranslation=True`, and
  `profile.Create(…, false, false)` still yields exactly 5 / 3 with `Disabled.Tx.Count = 0`;
- broad table **RX 470 / TX 470**, manifest rows excluded by the chain guard **RX 165 / TX 164**, and
  **0 approved pairs displaced by the broad table** — the same four totals as before 14.2 and before 14.3/14.4,
  with the demand list now **9 rows (RX 3 / TX 6)**, because each demand converts one refusal into a keep and
  drops exactly one rival. `tools/explain_broad_mapping_walk.js` on the 03:43 source reports
  `manifest rows=735 nonIdentity=634`, `RX kept=470 excluded=165 (dupKey=7 chain=165) demanded-seeded=3`,
  `TX kept=470 excluded=164 (dupKey=9 chain=164) demanded-seeded=6`;
- `Rx.Resolve(1456)=345`, `Tx.Resolve(1071)=1544`, `Rx.Resolve(217)=716` from the binaries, and all nine demand
  rows read back out of the compiled resolvers in the acceptance suites: `Rx.Resolve(810)=80`,
  `Rx.Resolve(1789)=142`, `Rx.Resolve(1967)=1955`, `Tx.Resolve(1435)=1438`, `Tx.Resolve(971)=1913`,
  `Tx.Resolve(778)=1623`, `Tx.Resolve(171)=1937`, `Tx.Resolve(1335)=1727`, `Tx.Resolve(197)=1731`, plus the
  purchase answer path `Tx.Resolve(656)=157`. The displaced rivals resolve to themselves (`Tx.Resolve(2021)=2021`,
  `Rx.Resolve(685)=685`), and the refused farm request still passes through: `Rx.Resolve(1192)=1192` — the
  resolver's own verdict, not a choice, and unchanged by this increment;
- `EnableBroadSystemMappings` **compiled default = False** — the armed state comes from `bin/settings.ini`
  line 52, which is what makes `INI-1` a real durability gap rather than a footnote;
- `ProtocolCaptureFullBody=False`, `ProtocolDumpMaxFileBytes=8388608`, `ProtocolDumpKeepRotations=4` — capture
  settings untouched by this task, and the source of the `CAPTURE-1` arithmetic.

Build success is not treated as compatibility: Task 14 §3 forbids it, and the compiled-state rows above are the
evidence instead. The only runtime facts in this report are the ones the owner's own sessions left in the
retained register, and §3 records that the 03:43 binaries have not been booted, so nothing produced by this
rebuild has yet met a live client.

## 7. Test status

The post-rebuild sweep ran to completion: **42 runner verdicts — 37 PASS, 3 FAIL, 2 SKIPPED, 0 unexpected
reds**, with the per-runner table in §11.1 of [`Task14_1_Wardrobe_Recovery.md`](Task14_1_Wardrobe_Recovery.md)
and the full transcript in `${TEMP}/task14_1_final_sweep.log`. The three reds are red-by-design and each
refuses with its message quoted in that table: `tools/run_increment22_scratch_dryrun.sh`,
`tools/run_increment24_scratch_dryrun.sh` and `tools/run_increment24_validation.sh` all fail closed because
they pin the **pre-Increment-25** state they were written against, not because behaviour regressed; the two
SKIPPED are `tools/run_increment22_mutation_controls.sh` (the owner's standing exclusion — `T13-22`, never
reported as passing) and `tools/run_task14_1_sweep.sh` itself (running itself would recurse). All three Task 14
suites pass against these binaries: **14.1 = 69 checks**, **14.2 = 117 checks**, **14.3/14.4 = 105 checks**.
The tally is `LC_ALL=C grep '^RESULT' … | awk '{print $2}' | sort | uniq -c` over the transcript, which counts
verdict lines only — one further `RESULT: 89 PASS / 0 FAIL` line in that log is the increment-7 suite's own
internal check tally, printed immediately before its `RESULT PASS`, and is not a verdict.

Standing rules that table is produced under: every `tools/run_*.sh` is executed except the one the owner
excluded; a fail-closed refusal is reported as red **with its message quoted** and its supersession named;
no assertion was narrowed anywhere in this task to obtain a green; and §11.1 also carries the disclosure that
an earlier sweep in this window ran the excluded runner against the owner's standing instruction, which is
reported as void rather than used as evidence. One method lesson from this same window is recorded rather
than quietly fixed: a byte-share figure had been computed by summing row text *without* the CRLF terminator
and then labelled MB beside a terminator-inclusive percentage. Every dump figure published in §5 and §4 above
now comes from one stated method — lines counted with their terminator, header lines excluded, the
`pre-current-schema` file excluded.

## 8. Changes awaiting owner approval

1. **Live session (`LIVE-1`)** — four procedures are written and waiting, and **all four need a boot of the
   03:43 binaries** (nothing running has yet carried the 14.3/14.4 demands): §12 of the 14.1 report (bag),
   §12 of the 14.2 report (six shop checks, ending on whether the answer arrives on S->C 157 and the four
   replies on 1913/1623/1937/1727), §12 of the 14.4 report (check-in panel on wire 1731, one claim attempt and
   its expected fail-closed reason, the legacy 2298/2299 round trip, and the server-setting behaviour the
   displaced rival used to own), and the Lobby walk. It needs the owner's Client only.
2. **The ten rivals the nine demands displace.** Each is a configuration-selected-table change, not an
   owner-authorization change — `ApprovedRxEntries` / `ApprovedTxEntries` stay the owner's record (5 RX /
   3 TX) and `tools/approved_activation_set.js` still reports `ARMED_APPROVED`. Listed by name because each
   one is deliberately dropped, and the owner may value the rival:

   | Displaced pair | Named as | Dropped by | Rows on the rival's key side |
   |---|---|---|---|
   | `RX 80→798` | `GUILDMATCH_GET_PARTY_ID_REQ` | `RX 810→80` | 0 (C->S 80) |
   | `RX 685→810` | `PIERO_OLYMPIC_GET_TOTAL_GROWTHPOINT_REQ` | `RX 810→80` | 0 (C->S 685) |
   | `RX 142→428` | `COUPLE_CREATE_COUPLE_INFO_ACK` | `RX 1789→142` | 0 (C->S 142) |
   | `TX 565→1435` | `STRENGTHEN_PURIFY_ITEM_OK_ACK` | `TX 1435→1438` | 0 (S->C 565) |
   | `TX 1132→971` | `COUPLE_MODIFY_COUPLE_INFO_ACK` | `TX 971→1913` | 0 (S->C 1132) |
   | `TX 1623→1570` | `STRENGTHEN_PURIFY_ITEM_FAILED_ACK` | `TX 778→1623` | 0 (S->C 1623) |
   | `TX 1937→754` | `DRAGON_ALCHEMIST_UNIT_BONUS_NOTIFY` | `TX 171→1937` | 0 (S->C 1937) |
   | `TX 1585→1335` | `CLIENT_WEB_PAGE_URL_REQ` | `TX 1335→1727` | 0 (S->C 1585) |
   | `RX 1793→1967` | `ONEDAY_MISSION_GET_USER_MISSION_FINISH_COUNT_ACK` | `RX 1967→1955` | 0 (C->S 1793) |
   | `TX 2021→197` | `GET_SERVERSETTING_INFO_CHANGED_ACK` — the R187237 CSV calls 2021 `FATIGUE_RECV` | `TX 197→1731` | 0 (S->C 2021) |

   The key side is the number that decides whether a pair can fire at all, and in all ten cases it has
   never appeared in the 4,226-row / 31-connection register — which is what made the rivals spendable. Stated with equal
   care, the *value* side is not uniformly empty: four displaced rivals emit a number that does carry
   traffic (C->S 810 = 22 rows, the bag request the 14.1 demand exists for; C->S 428 = 22 rows, the unnamed
   request behind `428-1`; S->C 971 = 22 rows and S->C 1335 = 3 rows, both the shop replies leaving
   un-translated, i.e. the defect the demands repair). In every one of those five cases the traffic is carried
   by the **demand**, not by the rival being displaced. The fifth such case is this increment's own: raw 197 outbound carries
   22 rows / 22 connections, which is exactly the check-in answer this demand re-addresses — those frames
   were **not** produced by the `TX 2021→197` pair (they arrive with `map=no`, i.e. the packet stamps 197
   itself), which is why E13 could call the displacement a move of no observed frame. Each drop is named at
   its demand in `BroadTestMappingSet.cs`, and both censuses carry **both sides** of every rival wire
   (`Task14_2_shop_wire_census.tsv` / `…_post_activation.tsv` for the first eight,
   `Task14_3_4_lobby_systems_census.tsv` for the last two), so the key-side / value-side distinction is
   re-derivable rather than asserted.
3. **`REDACT-1`** — whether the 44 unmasked `Log.` account lines, including the 3 in the shared catch-all,
   should be routed through `CaptureRedactionPolicy.RedactAccount`.
4. **`CAPTURE-1`** — permission to change the dump instrument (per-(direction, opcode) row budget, task #201)
   so that bodies survive a session; without it `BODY-1` cannot be closed by any later increment.
5. **`ENTRY-1` / `ATOM-1` / `428-1`** — three rulings recorded in §5 and in §13 of the 14.2 report; each is a
   decision to implement or not implement, not a defect to fix blindly.
6. **`T13-22`** — a ruling on the excluded runner.
7. **`INI-1`** — whether the deployment ini should gain a tracked template, given that the compiled default of
   the broad-table switch is false.
8. **`ATT-1` / `ATT-2` — two reward-data asks, not two code asks.** 14.4's claim path is implemented and
   reachable; what it needs to be *completable* is (a) the schedule file the handler reads
   (`bin/Logs/script/attendancerenewal/essennewattendancereward.txt`, absent, with no producer in this tree)
   and (b) rows for the current month, because the starter configuration shipped in `database/` ends
   **2026-10-31** and zeroes its first ten days. Task 14 §2 P4 forbids inventing a reward schedule, and §4
   forbids writing to the owner's database, so both are owner inputs. The parser's line format and the two
   tables it reads are quoted in §4f and §3 of the 14.4 report so the owner can supply the data without this
   session guessing at it.
9. Nothing in this task proposes a database change: §8 of the 14.1 report is **None**, §8 of the 14.2
   report is **None**, §8 of the 14.3 report is **None** and §8 of the 14.4 report is **None**, and Task 14 §4
   keeps that default for 14.5.

---

*Written under Task 14 §7. Does not claim the project is playable: R187237 reaches the Lobby as far as a
live session can prove; the bag, the shop, the item-attribute request and the check-in reply are **routed** at
the compiled level, and 14.1/14.2 routing has additionally been seen carrying traffic in the owner's own
02:15:20 session (§14 of the 14.2 report); no wardrobe opening, purchase, farm entry or check-in claim has been
observed succeeding; and the farm stays un-reached by a measured refusal that Task 14 §1 forbids papering
over, not by an omission.*
