# Task 14 — Overall Progress

Living status document for **TalesRunner Server Emulator — Task 14 / Legacy System Recovery &
R187237 Compatibility**. One section per §7 requirement. Updated at the end of every increment; the
per-priority detail lives in `Task14_<n>_*_Recovery.md` in this directory.

Measured state at the time of writing: branch `master`, HEAD `abc7e2b` (Task 13 Increment 24 delivery),
working tree carrying **Increment 25 + the enable-all task + Task 14.1 + Task 14.2** uncommitted until
this document's commit pair lands. Release was rebuilt 2026-11-15 **01:46** (exit 0), all six `bin/*.exe`
carry that timestamp, and `tasklist` reports no AgentServer / RoomServer / LoadBalanceServer / RelayServer /
CommunityAgentServer process — so no second instance is waiting to be duplicated, and no boot of the new
binaries has happened yet.

---

## 1. Current priority

**Task 14.3 — Farm / Public Park (P3).** 14.1 and 14.2 are each delivered to the point where only a live
client can take them further, so the next thing that can be *implemented* rather than waited for is P3.
Its starting state is a per-pair census rather than a guess, and the census **overturned the first reading of
it**: the manifest holds **11 rows named `FARM` and 0 named `PARK`**, and far from being unexercised, the
retained register already shows the farm path half-working. Eight of the eleven pairs carry no traffic on
either side; three carry the observed traffic that decides what to do next —

| farm pair (manifest) | what the register shows |
|---|---|
| `eServer_FARM_REQ` **1192→1122** | **21 connections sent C->S 1192 and 0 of them were mapped** — inbound the number resolves to itself, and the Agent's own enum calls 1192 the combination-shop item-detail request. **It is NOT the same shape as the shop's `RX 1789` defect, and §3 now measures why: 1192 and 1122 are each already the *output* of a pair that is working** (`RX 1614→1192` translating on 21 connections, `RX 1122→455` translating on 21 more), so taking the farm pair would switch two live systems off, not zero. It is still the head candidate — but its demand must be proved in a scratch dry-run before anything is written, and refused if the cost is real. |
| `eServer_FARM_ACK` **1211→1958** | the reply is emitted and **mapped on 21 connections onto wire 1211** — already kept by the walk, so no demand is needed. One row leaves on **1958** unmapped, which the CSV names `eRoom_GUILDFARM_CHANGE_MAP_TYPE_NOTIFY`; that row predates the broad table (see §3), so it is stale, not an active collision. |
| `eServer_FISHING_FARM_MASTER_REWARD_REQ` **1852→1031** | 21 rows, **all mapped** — already correct. |

The handlers exist and are dispatched by logical enum
([ClientConnection.cs:821-877](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L821)
for `FarmHandle` / `GuildFarmHandle`,
[:556](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L556)
for `ParkHandle.Handle_CapsuleMachineV2Protocol`), so 14.3 starts from a known routing failure whose one
apparent paradox is already explained in §3 — the mapped reply is login traffic, not an answer to the
unrouted request — and not from a survey, and not from a pair invented for the eight silent rows. Task 14
§2 P3's constraint applies throughout: no forcing the client into a place, no fake success response.

Sequence: 14.3 farm → 14.4 daily check-in (which starts from a measurement, see §4) → 14.5 events.

## 2. Completed

| Item | What shipped | Highest evidence level reached |
|---|---|---|
| **14.1 — bag / wardrobe path** | The configuration-selected broad test table now holds the pair the client's own bag request needs (`RX 810→80`, [BroadTestMappingSet.cs:59](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L59)) and the pair its reply needs (`TX 1435→1438`, [BroadTestMappingSet.cs:83](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L83)), each taken before the manifest walk with its capture citation and the rival it displaced named in the source. No handler, serializer, stored procedure or DB record changed. | **4 Release build + 5 authorized runtime startup** (one Agent boot, gates and populations read from the boot log). **Not 6**: no client has asked for its bag since. |
| **14.2 — shop / purchase path** | Five more demanded pairs, each chosen only after a census measured the 66 shop-named manifest rows against the 29-connection register: the buy request itself (`RX 1789→142`, `SHOP_BUY_PRODUCTS_TOGETHER_REQ`, [:73](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L73)) and the four replies the owner reports missing — category [:96](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L96), cash check [:102](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L102), wish list [:109](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L109), combination-shop use info [:116](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L116). The purchase *answer* pair (`TX 656→157`) needed no demand — the walk already keeps it. `ShopHandle`, its currency checks and both procedures are untouched, **14 shop-named pairs were deliberately
not demanded** — 22 carry traffic and the walk already keeps both their sides, 32 carry no observation on any
side, 6 are identity rows, and the 1117 entry-system stub is recorded **NOT IMPLEMENTED** (its reason is the only
one pinned in source, checks C08-C10; the grouping is a measurement, reproducible from the two commands named in
the 14.2 report §6), and §8 of the 14.2 report is **None**. | **4 Release build** only. **Not 5** — the 01:46 binaries have never been booted — and **not 6**: routing is not a purchase. Steps 7–11 and 13 of Task 14 §2 P2 remain unmeasured behind `BODY-1`. |
| Task 14 evidence artifacts | `reports/Task14/evidence/Task14_1_inventory_stored_procedures.sql` — the four inventory procedures verbatim from the owner's schema dump, via `tools/gen_task14_1_proc_evidence.js`; and `reports/Task14/evidence/Task14_2_shop_wire_census.tsv` — 46 register-derived rows (both sides of all 7 demands, both sides of all 8 displaced rivals, 16 context rows), via `tools/gen_task14_2_shop_census.js`, carrying its input sha256 and row count in the header. | Reproducible from the dump / register; read-only, no account identifier. The `.sql` is **procedure definitions only, no table data and no credentials** (11 781 bytes; its header pins the dump's sha256 and the line each procedure was read from) — that is why it is committed while `database/` stays excluded by [.gitignore:64](file:///D:/TRTH_SERVER_20261028-main/.gitignore#L64) for being a 104 MB install input *with table data*, and why `tools/run_task14_1_acceptance.sh` can still read it: the file is the input to 14.1's stored-procedure checks, so leaving it out would ship a suite that is red on a fresh clone. Nothing from it was ever executed. |
| Task 14 acceptance suites | `tools/tests/Task14InventoryRoutingAcceptance.cs` + `tools/run_task14_1_acceptance.sh` (**69 checks**) and the shop suite + `tools/run_task14_2_acceptance.sh` (**101 checks**, A 23 / B 16 / C 10 / D 14 / E 27 / F 11) — sections A–F judging the shipped resolvers, profile factory and broad walk as the live connection would, and reading the login-only code (dispatch, `ItemHandle`, `ShopHandle`, the shims, both serializers, `PacketWriter`) and the stored-procedure text as **text**, so a rename or a widened field turns a line red. Both runners supply the authorization flags the C# controls need. | **Both PASS against the 01:46 binaries** in the final sweep, each with its own printed NOTE stating what it does *not* prove. |
| Two preserved guards repaired, not relaxed | increment-8 **T12** (evidence-widening) now names *both* shipped mapping sources and derives them from source, pinned to the compiled table's 470/470/165/164; increment-8 **T15** (capture bound) now states Task 14 §3's actual bounded claim by key **value**. | Green, each new branch proven able to fail in a temp mirror. |
| Three instrument holes closed | the scratch-dryrun runners delete their temp `exe` before compiling; increment-8 case 15 and increment-7 case 9 read `settings.ini` keys by name/value instead of by substring; `tools/explain_broad_mapping_walk.js` became the single require-able replay of the shipped walk so nothing re-implements the chain guard. | Green, plus the substring hole's cause is recorded (a comment at [bin/settings.ini:32](file:///D:/TRTH_SERVER_20261028-main/bin/settings.ini#L32)). |
| Stale mutation controls re-pointed | 5 controls of `tools/run_increment24_mutation_controls.sh` (C06/E02/E03/E04/E06) compared the **Increment 24** dry-run markdown, but the suite's `COMMITTED` pointer moved to the Increment 25 artifact in the previous increment, so the controls had drifted, not the checks. They now live only in `tools/run_increment25_mutation_controls.sh`, where all five bite. | `run_increment24_mutation_controls.sh` **23/23 ok**; `run_increment25_mutation_controls.sh` green. |
| The sweep itself preserved as a runner | `tools/run_task14_1_sweep.sh` executes every `tools/run_*.sh` in the repo, writes `RESULT <verdict> <path>` per runner plus the full transcript to `${TEMP}/task14_1_final_sweep.log`, and skips only itself (recursion) and the owner-excluded runner (SKIPPED). §7's table is its output, not a hand-tally. | Green; re-runnable by the owner. |

## 3. In progress

- **14.3 Farm / Public Park census — done, read-only, and it corrected an earlier reading of the same
  register.** **11 manifest rows named `FARM`, 0 named `PARK`** (counted over the 735 `new Entry(…)` rows of
  [R187237OpcodeTable.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs)
  by name, not by substring — `MOUNT` inside `COMPETITION_…_COUNT` is why a loose grep over-counts), and each
  of the eleven pairs measured on both sides against the 4,031-row register: 8 silent, 3 with traffic, in the
  pattern §1 tabulates. `FarmHandle` / `GuildFarmHandle` / `ParkHandle` are already dispatched by logical
  enum ([ClientConnection.cs:821-877](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L821),
  [:556](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L556)).
  **No pair has been taken for 14.3 yet.** The replay of the shipped walk
  (`node tools/explain_broad_mapping_walk.js eServer_FARM_REQ eServer_FARM_ACK
  eServer_FISHING_FARM_MASTER_REWARD_REQ`) agrees with the register row-for-row: `FARM_REQ` is refused on
  **both** sides — `RX 1192 DROPPED(output-is-kept-input(chain))` and `TX 1122 DROPPED(input-is-kept-output(chain))`
  — while `FARM_ACK` and the fishing-reward request are kept on both sides, which is exactly why only they
  show `map=yes` in the capture. The two numbers that looked contradictory are explained from source: the
  mapped `FARM_ACK` on 21 connections is **not** an answer to the unmapped request — `LoginTrafficManager.cs:163`
  pushes [`LoginFarm_GetMyFarmInfo`](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/LoginFarm_GetMyFarmInfo.cs#L52)
  during login traffic and that class stamps `eServer_FARM_ACK`, so the server volunteers farm state the
  client asked for and never gets a routed question for; and the single unmapped emission on **1958** is
  `2026-11-13T04:53:22.900Z`, i.e. a boot before the broad table existed — the kept `TX 1958→1211` pair is
  what stops a farm ACK landing on the wire the CSV calls `eRoom_GUILDFARM_CHANGE_MAP_TYPE_NOTIFY`. **The
  displacement cost is now measured, and it is not the cost 14.2's demands paid.** The kept pairs that own the
  farm numbers are `RX 1614→1192` ([R187237OpcodeTable.cs:541](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L541),
  `eServer_COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_REQ`) and `RX 1122→455`
  ([:390](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L390),
  `eServer_COMPETITION_EVENT_PLAYERCOUNT_LIST_REQ`), and unlike every rival displaced in 14.2 **both of their
  key sides are busy**: the register holds 21 rows `raw=1614 logical=1192 mapping=yes` and 21 rows
  `raw=1122 logical=455 mapping=yes` — two systems whose requests are translating correctly today — while the
  farm request's own 21 rows on `raw=1192` are all `mapping=no`. What that says about the running server is
  traceable without booting it: 21 connections send a 5-byte (3-byte body) frame, `mapping_applied=no` is the
  capture instrument recording that the resolver handed back the number it was given, and 1192 *is*
  `Opcodes.eServer_COMBINATION_SHOP_GET_ITEM_DETAIL_INFO_REQ` (`Opcodes.cs:392`), so the `switch` that judges
  the resolved number
  ([ClientConnection.cs:1175](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1175))
  reads it as a combination-shop item-detail request and calls `CombinationShopHandle.Handle_ItemDetailInfo` —
  not a swallow by the catch-all, and not the `FarmHandle` switch that waits earlier in the same method at
  [ClientConnection.cs:817-824](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L817).
  Seeding `1192→1122` as a demand puts 1192 in
  the table as a key, which makes 1614's *value* a key and 1122's *key* a value, so the guard's own rule
  predicts it would refuse both of them; on the TX side the mirror pair `455→1122` is owned the same way. That
  prediction is why the next step is a scratch dry-run of exactly that candidate set rather than a comment and
  a demand row: if the two live pairs really go, the farm pair is **refused on cost** and the finding is that
  wire 1192 is claimed by two systems at once, which no mapping can fix. Task 14 §1 forbids inventing mappings
  for the eight silent rows, so they stay recorded and untouched.
- **14.2 steps 7–11 and 13.** `ShopHandle.Handle_BuyItem` has never been reached in the retained corpus, so
  currency validation, the `usp_shopBuyProductItemDescNum_New` / `usp_shu_buyItem` calls, item insertion,
  currency deduction and the client-side result are **unverified**, not verified-and-working. Task 14 §2 P2
  says do not assume the problem is opcodes alone; the honest position is that the opcode failure was the
  first wall, it is now repaired at level 4, and everything behind it is unmeasured.
- **P5 live session (inherited Task 13 item, task #182).** Still needs the owner at a keyboard. Three §12
  procedures are now written and waiting — bag rendering (14.1), the six-step shop check (14.2) and the
  Lobby walk — so the blocked item is the session itself, not preparation.

## 4. Not started

**14.5 Events** has had no reading at all. **14.4 Daily Check-in** has not been implemented, but it is not an
open question either — its head symptom is already measured, which is why it is scheduled after 14.3 rather
than before it: the retained dump shows the attendance request `C->S 1615`
(`NEW_ATTENDANCE_GET_USER_INFO_REQ`) answered on `S->C 197`, a wire the client CSV names
`GET_SERVERSETTING_INFO_CHANGED_ACK` and the register records with `mapping_applied=no`, while the request's
own logical resolves to **273 `AMBIGUOUS`** because two `Opcodes` members share that value
(`AGENT_OPCODES_ENUM_DUP_VALUE`). The two opcodes take **99.6 % of the rows and 98.9 % of the recorded bytes**
of the five current-schema rotations, **66,163 requests from one connection in 1,157 s = 57.2 requests/s** —
a client hammering a question the server answers on the wrong wire. 14.4 starts from that pair, not from a
survey.

§5 of Task 14 (lineage comparison against the original sources) is **NOT STARTED** and is limited by a fact
recorded once here rather than re-litigated: no earlier-generation server source exists in this repository,
so the lineage reading is confined to this tree's own history, comments and version constants, as Task 14 §5
permits.

## 5. Blockers

| ID | Blocker | Owner | Consequence until cleared |
|---|---|---|---|
| `LIVE-1` | A live Client session driven by the owner (Qoder does not automate the client or touch credentials). | Owner | 14.1 cannot move above level 5 and 14.2 cannot move above 4; hypotheses H2 (single-page bag reply) and H3 (the paged reply echoes the broadened `position`) stay undecided; no P2/P3 verification either. |
| `BODY-1` | The purchase request body layout is **UNKNOWN**: the captured frame is 71 bytes = 2 opcode + **69 body**, and the shipped parser consumes `8 + 56n`, which 69 never is. The client CSV row for 1789 has an empty `Wire` column, so no layout is published either. | Owner's live session (it must *capture* the frame) | Inventing a body is what Task 14 §1 forbids, so `Handle_BuyItem` stays exactly as shipped; steps 7–11 and 13 of P2 are unmeasurable. |
| `CAPTURE-1` | Bodies do not survive a session: the five current-schema rotations span only **19 min 17 s**, and the two attendance opcodes alone generate **1.96 MB/min** (1.98 MB/min for the dump whole), so raising `ProtocolDumpKeepRotations` / `MaxFileBytes` would need gigabytes. | Qoder, as its own increment (task #201) | The 16:14–19:55 frames — including every purchase attempt — are unrecoverable. Needs a per-(direction, opcode) row budget, keeps schema v4 and fail-closed redaction, and needs its own acceptance suite. |
| `ATOM-1` | No atomicity across the items of one purchase: the handler loops the list and opens its own `MySqlConnection` per item ([ShopHandle.cs:93-95](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L93), [:425-436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L425)), no `MySqlTransaction`. | Owner ruling (a transaction wrapper is a reviewed change) | The P2 requirement *"no duplicate purchases or currency deductions"* cannot be answered from source alone; the only guards present are inside the procedures plus the `Duplicate entry` reconciliation at [:466-479](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L466). |
| `REDACT-1` | Account identifiers reach the log unmasked: `grep -rn 'Log\.' AgentServer --include=*.cs \| grep UserID` = **51 lines in 18 files**, 7 already through `CaptureRedactionPolicy.RedactAccount`, **44 not**, 3 of them in the shared catch-all at [LobbyUnhandledHandle.cs:205](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs#L205). | Owner ruling | Recorded, not edited: rerouting a line every system shares is a redaction change, not a shop fix, and belongs to neither 14.2 nor 14.3. |
| `ENTRY-1` | `ENTRY_SYSTEM_SHOP_SCHEDULE_REQ` (C->S 1117, asked by 21 connections) has **no implementation** — only a stub serializer that emits `openFlag = 1` and an end stamp 50 years out. | Owner decision | Deliberately **not demanded**: answering "is the shop scheduled to open" with "open, never closes" is a mock, which Task 14 §1 forbids. Recorded as NOT IMPLEMENTED (stub only). |
| `428-1` | C->S 428 is sent by 21 connections, the client CSV names no packet at 428, and the manifest has no row whose raw value is 428. | Owner's live session | It is the *logical* of the couple ACK the RX 1789 demand displaced. Recorded, not mapped — inventing a name for an unnamed request is exactly what §1 forbids. |
| `DB-1` | Reading anything about `usp_getCharacterAvatarItem` beyond its stored text requires executing it, which Task 14 §4 forbids without authorization. | Owner | Row counts and the `fdUsing` filter's real effect are quoted from the procedure body, not measured. |
| `T13-22` | `tools/run_increment22_mutation_controls.sh` is **not run at the owner's instruction**. Its A2/A3/X9 controls still mutate text that no longer exists in the shipped tree (`grep -c` over `git show HEAD:` of the three targets returns 0 for each), so it cannot go green as written. | Owner ruling | Reported as SKIPPED, never as passing. Either the exclusion is lifted so the three controls can be re-pointed and verified, or the runner is retired in favour of the Increment 25 equivalent that already covers the same rules. |
| `INI-1` | `bin/settings.ini` is gitignored, so every deployment switch (both translation gates, the broad-table switch, the capture keys) lives outside version control and is not restored by a checkout. | Owner | A machine rebuild silently returns to compiled defaults — and the compiled default of `EnableBroadSystemMappings` is **false**, so every 14.1/14.2 repair is off until the ini says otherwise. Already recorded as a durability gap in the Task 13 log. |

## 6. Build status

`MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release` → **exit 0**, 0 errors, no new warnings
(123 pre-existing legacy field/enum warnings — CS0169 55, CS0414 24, CS0649 21, CS0219 9, CS0618 6, CS0661 4,
CS0660 4, counted from the full build transcript rather than a tail of it, and **none** in a file this task
touched), **2026-11-15 01:46**; all six `bin/*.exe` carry that timestamp
and `tasklist` shows no server process, so nothing is running the old binaries and nothing is waiting to be
duplicated. `tools/post_build_gate_probe.ps1` reads the compiled state back out of the binaries:

- authorized set **RX 5 / TX 3**, gates `EnableRxTranslation=True`, `EnableTxTranslation=True`, and
  `profile.Create(…, false, false)` still yields exactly 5 / 3 with `Disabled.Tx.Count = 0`;
- broad table **RX 470 / TX 470**, manifest rows excluded by the chain guard **RX 165 / TX 164**, and
  **0 approved pairs displaced by the broad table** — the same totals as before 14.2, because each demand
  converts one refusal into a keep and drops exactly one rival;
- `Rx.Resolve(1456)=345`, `Tx.Resolve(1071)=1544`, `Rx.Resolve(217)=716` from the binaries, and the shop path
  from the compiled resolvers in acceptance section B: `Rx.Resolve(1789)=142`, `Tx.Resolve(656)=157`, the four
  reply pairs emitting on 1913 / 1623 / 1937 / 1727 while the eight displaced rivals pass through;
- `EnableBroadSystemMappings` **compiled default = False** — the armed state comes from `bin/settings.ini`
  line 52, which is what makes `INI-1` a real durability gap rather than a footnote;
- `ProtocolCaptureFullBody=False`, `ProtocolDumpMaxFileBytes=8388608`, `ProtocolDumpKeepRotations=4` — capture
  settings untouched by this task, and the source of the `CAPTURE-1` arithmetic.

Build success is not treated as compatibility: Task 14 §3 forbids it, and the runtime rows above are the
compiled-state evidence instead.

## 7. Test status

The post-rebuild sweep ran to completion: **41 runner verdicts — 36 PASS, 3 FAIL, 2 SKIPPED, 0 unexpected
reds**, with the per-runner table in §11.1 of [`Task14_1_Wardrobe_Recovery.md`](Task14_1_Wardrobe_Recovery.md)
and the full transcript in `${TEMP}/task14_1_final_sweep.log`. The three reds are red-by-design and each
refuses with its message quoted in that table: `tools/run_increment22_scratch_dryrun.sh`,
`tools/run_increment24_scratch_dryrun.sh` and `tools/run_increment24_validation.sh` all fail closed because
they pin the **pre-Increment-25** state they were written against, not because behaviour regressed; the two
SKIPPED are `tools/run_increment22_mutation_controls.sh` (the owner's standing exclusion — `T13-22`, never
reported as passing) and `tools/run_task14_1_sweep.sh` itself (running itself would recurse). Both Task 14
suites pass against these binaries: **14.1 = 69 checks**, **14.2 = 101 checks**.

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

1. **Live session (`LIVE-1`)** — three procedures are written and waiting: §12 of the 14.1 report (bag),
   §12 of the 14.2 report (six shop checks, ending on whether the answer arrives on S->C 157 and the four
   replies on 1913/1623/1937/1727), and the Lobby walk. It needs the owner's Client only.
2. **The eight rivals the seven demands displace.** Each is a configuration-selected-table change, not an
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

   The key side is the number that decides whether a pair can fire at all, and in all eight cases it has
   never appeared in the 4,031-row register — which is what made the rivals spendable. Stated with equal
   care, the *value* side is not uniformly empty: four displaced rivals emit a number that does carry
   traffic (C->S 810 = 21 rows, the bag request the 14.1 demand exists for; C->S 428 = 21 rows, the unnamed
   request behind `428-1`; S->C 971 = 21 rows and S->C 1335 = 3 rows, both the shop replies leaving
   un-translated, i.e. the defect the demands repair). None of that traffic was produced by the rival pair,
   and `Task14_2_shop_wire_census.tsv` carries both sides of all sixteen rival wires so the distinction is
   re-derivable rather than asserted. Each drop is named at its demand in `BroadTestMappingSet.cs`.
3. **`REDACT-1`** — whether the 44 unmasked `Log.` account lines, including the 3 in the shared catch-all,
   should be routed through `CaptureRedactionPolicy.RedactAccount`.
4. **`CAPTURE-1`** — permission to change the dump instrument (per-(direction, opcode) row budget, task #201)
   so that bodies survive a session; without it `BODY-1` cannot be closed by any later increment.
5. **`ENTRY-1` / `ATOM-1` / `428-1`** — three rulings recorded in §5 and in §13 of the 14.2 report; each is a
   decision to implement or not implement, not a defect to fix blindly.
6. **`T13-22`** — a ruling on the excluded runner.
7. **`INI-1`** — whether the deployment ini should gain a tracked template, given that the compiled default of
   the broad-table switch is false.
8. Nothing in this task proposes a database change: §8 of the 14.1 report is **None** and §8 of the 14.2
   report is **None**, and Task 14 §4 keeps that default for 14.3–14.5.

---

*Written under Task 14 §7. Does not claim the project is playable: R187237 reaches the Lobby as far as a
live session can prove, the bag and the shop are now **routed** at the compiled level, and no wardrobe opening
or purchase has been observed succeeding.*
