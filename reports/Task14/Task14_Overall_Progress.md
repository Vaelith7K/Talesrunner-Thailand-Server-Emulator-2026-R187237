# Task 14 — Overall Progress

Living status document for **TalesRunner Server Emulator — Task 14 / Legacy System Recovery &
R187237 Compatibility**. One section per §7 *Required Deliverables* requirement (the 2026-11-14 document).
Updated at the end of every increment; the per-priority detail lives in `Task14_<n>_*_Recovery.md` in this
directory.

**Two Task 14 documents govern this campaign and they number their sections differently.** *Legacy System
Recovery & R187237 Compatibility* — delivered 2026-11-14 00:39 Thailand, 564 lines, sha256 prefix
`ab98c45b1d6e7dc9` — is the one 14.1–14.4 were written under. *TASK 14 — FULL LEGACY SYSTEM RECOVERY (Live
Findings Stabilization + Shu Transformation System Recovery)* — delivered 2026-11-15 21:31 Thailand, 672 lines,
sha256 prefix `b0f36895261f0bbb` — is the one 14.6 is executing. Convention adopted here: a bare "§N" means the
2026-11-15 document, and a pointer into the 2026-11-14 one says "(2026-11-14)". They disagree exactly where this
campaign cites most: **§2** is the five priorities there and the seventeen strict rules here; **§4** is
*Database Safety* (`:373`) there and *Track A — Shop Purchase Limit* here; **§5** is *Source Lineage and Legacy
Comparison* (`:402`) there and *Track B — Wardrobe / Unequip* here. §1 corrections 5 and 6 of
[`Task14_Live_Findings_Stabilization.md`](Task14_Live_Findings_Stabilization.md) carry the full mapping — and the
retraction of this increment's first, wrong reading of it, which treated the two as one document and published
three correct citations as dangling pointers.

Delivery state: branch `master`, production commit **`5a8bc0d`** (Task 14.6 wardrobe reply routing, tooling
and tests), based on `575d662` (the Task 14.3/14.4 close-out; its production half is `e8db74a`). This document,
the Task 14.6 reports, the live-findings census and the appended implementation log ship in the following
reports/evidence commit; they do not contain their own commit hash. Release was rebuilt 2026-11-15 **22:18:55** Thailand (exit 0),
the executable outputs belong to that build (AgentServer 22:18:55, RoomServer 22:18:59), and `tasklist` reports no AgentServer / RoomServer / LoadBalanceServer
/ RelayServer / CommunityAgentServer process — so **no boot of the 22:18 binaries has happened yet**.

The **03:43** binaries, by contrast, *were* booted — twice, over three client connections — and that is the
single biggest change to this document since the last increment: `af0d4588-000001` and `-000002` from the
08:30:13 Thailand boot and `c6666f68-000001` from the 12:27:36 boot, **578 new register rows**. The corpus is
now **4,804 rows / 34 connections / 106,196 retained dump frames** (register sha256 prefix `2df5adc7b6f9`;
43,029,442 bytes of dump, of which 43 frames are body-less `cap_len=0` login/handshake rows and the other
106,153 carry their full hex). Two instrument cautions, both learned this increment and both written up in the
corpus note at the head of
[`Task14_Live_Findings_Stabilization.md`](Task14_Live_Findings_Stabilization.md): the register is a
**first-seen** table — `timestamp_utc` never updates for a repeated tuple — so its newest row
(`2026-11-15T05:39:46.240Z`) is the last *new combination* seen, while the frame-level dump shows the third
connection still running 1 h 54 min later to `07:33:48.508Z`; and the outer login numbers 2, 8, 9, 10 are also
`eShuProtocol` *inner* values, which only the packet body (`52-03-…`) tells apart. Two consequences of the
boots follow, both corrections of what this document used to claim: the demands it called unobservable —
`RX 1967→1955` and `TX 197→1731` — are each **live on 3 connections** (census `A-demand-RX` / `A-demand-TX`),
and the one shipped demand still carrying **0** rows is the newest, `TX 1408→716`, which only the 22:18 build
contains.

---

## 1. Current priority

**Task 14.5 — Events (P5) stays BLOCKED under the task's header and §1; unresolved Shu (§7) is one prerequisite, not the only gate.** The gate is the task's
own header line — "Priority: BLOCK Task 14.5 — Events until Task 14 prerequisites are genuinely satisfied" —
restated in §1 as "Do not start Task 14.5 Events" and in §15's status block as "Task 14.5 Events remains BLOCKED
until Task 14 prerequisites are genuinely satisfied". §12 sequences work by phase (A Evidence Review through
F Owner Live Test Preparation), not by priority number, so the prerequisites are the tracks themselves: §4 shop,
§5 wardrobe, §6 equipment/durability, §7 Shu, §8 farm/park, §9 check-in. Where the four tested ones now stand,
in one line each: **14.1** shipped, and since the 11-15 sessions both of its halves are
runtime-observed — plus a *second* routing defect found in 14.6 (the wardrobe answer was leaving on 1408, a
number the client assigns to Rainbow League), repaired as demanded TX pair `TX 1408→716` and waiting on its
first boot; **14.2** shipped and runtime-observed with all 55 retained purchase bodies decoding against the
handler's own offsets, so its remaining half is a live-data question (`SHOP-LIMIT-1`), not an opcode question
([`Task14_Live_Findings_Stabilization.md`](Task14_Live_Findings_Stabilization.md) §3); **14.3** is closed as a
*measured refusal* — taking the farm request's number would evict two pairs that are translating on 25 of the
34 captured connections today, and the client's two park numbers have no server-side counterpart at all
([`Task14_3_Farm_Recovery.md`](Task14_3_Farm_Recovery.md), blockers B-1 and B-3); **14.4** is shipped to the
limit the data allows, and its reply is now observed on wire 1731 on 3 connections, the rest blocked on reward
configuration the owner must supply
([`Task14_4_DailyCheckin_Recovery.md`](Task14_4_DailyCheckin_Recovery.md)). 14.4 is now the one priority with a
*before-and-after* measurement rather than a routing claim: the two pre-repair connections retained in the dump
asked the check-in question **22,377** and **21,553** times and were answered on wire 197 each time, and the
three connections on the 03:43 build each asked **once** and each got one `S->C 1731 map=yes` 7–17 ms later
(§7.6 of the stabilization report).

The reason 14.5 does not start is the new one: **Shu (§7) is not closed.**
[`Task14_Shu_System_Recovery.md`](Task14_Shu_System_Recovery.md)
ends in **BLOCKED — Owner Decision**. Its routing diagnosis is CONFIRMED end to end (both halves of the single
Shu transport opcode are unmapped, so `ShuSystemHandle` never runs and a Shu request is answered by the
official-competition handler on wire 693), the two manifest rows that would fix it collide with a live
channel-info pair in *both* directions, three shipped sites answer success without one — which fails §7.7
criterion 11 outright — and of the fourteen acceptance criteria the score is 5 UNKNOWN, 4 BLOCKED, 1 FAIL,
2 PASS, 1 SOURCE-ONLY, 1 CONFIRMED-as-not-satisfied. The gate asks for prerequisites "genuinely satisfied", and
§7.7's own sentence is "Do not close Shu System merely because its Login List renders". Re-opening Events now
would be the thing those two rules exist to prevent.

So the ceiling-raising items are, in order: the **`SHU-1` decision** (§13 of the Shu report — demand the pair,
renumber `eServer_CHANNEL_INFO_REQ`'s agent-side logical 1979 → 1961, or keep blocking), **`CAPTURE-1`**
(task #201, bodies survive rotation), and the owner-gated live session on the 22:18 binaries. These actions can proceed independently, but a `SHU-1` decision alone does not open 14.5: all required
prerequisites must be resolved and tested. Choosing to keep Shu blocked keeps Events blocked too. Task 14 §2's seventeen rules (the
2026-11-15 document) apply to 14.5 unchanged — rule 3 "Do not invent opcode mappings", rule 4 no invented packet
layouts or Inner Protocol values, rule 5 "Do not blindly activate every opcode", rule 9 "Do not create fake
success responses" and rule 10 no fake items, Shu instances, rewards or database records — and they are the
re-numbered restatement of what this document has always summarised as "no invented mappings, no mock systems,
no activation of opcodes that were never asked for": the mock sentence is verbatim §1 of the 2026-11-14 document
(`:37`, "Do not replace existing systems with simplified mock implementations"), and §1 corrections 5 and 6 of
the stabilization report record which of the two documents each "§N" in this campaign points at.

## 2. Completed

| Item | What shipped | Highest evidence level reached |
|---|---|---|
| **14.1 — bag / wardrobe path** | The configuration-selected broad test table now holds the pair the client's own bag request needs (`RX 810→80`, [BroadTestMappingSet.cs:61](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L61)) and the pair its reply needs (`TX 1435→1438`, [:104](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L104)), each taken before the manifest walk with its capture citation and the rival it displaced named in the source. No handler, serializer, stored procedure or DB record changed. | **4 Release build + 5 authorized runtime startup + 5 runtime-observed.** In the owner's 02:15:20 session the bag request was captured *translated* (`C->S 810` → logical 80, 1 frame, `mapping_applied=yes`) and its reply left on `S->C 1438` with the 1129-byte body the census measures. **Still not 6**: no owner report that the wardrobe rendered. **And corrected in 14.6**: "end to end" was only ever true of the request half — the wardrobe *answer* left on raw 1408 with `mapping_applied=no` on 6 connections and 12 frames, a number the client's CSV assigns to `RAINBOWLEAGUE_DISPOSITION_REWARD_FAILED_ACK`, with 0 rows on the wire 716 the client names `ITEM_ONOFF_ACK`. The 14.6 report's §1 correction 3 and row B2 say so, and `TX 1408→716` is the repair. |
| **14.2 — shop / purchase path** | Five more demanded pairs, each chosen only after a census measured the 66 shop-named manifest rows against the 29-connection register: the buy request itself (`RX 1789→142`, `SHOP_BUY_PRODUCTS_TOGETHER_REQ`, [:77](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L77)) and the four replies the owner reports missing — category [:119](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L119), cash check [:125](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L125), wish list [:132](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L132), combination-shop use info [:139](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L139). The purchase *answer* pair (`TX 656→157`) needed no demand — the walk already keeps it. `ShopHandle`, its currency checks and both procedures are untouched, **14 shop-named pairs were deliberately
not demanded** — 22 carry traffic and the walk already keeps both their sides, 32 carry no observation on any
side, 6 are identity rows, and the 1117 entry-system stub is recorded **NOT IMPLEMENTED** (its reason is the only
one pinned in source, checks C08-C10; the grouping is a measurement, reproducible from the two commands named in
the 14.2 report §6), and §8 of the 14.2 report is **None**. | **4 + 5, and the §12 question is now partly answered by capture**: the 01:46 binaries *were* booted (the owner's 02:15:20 session), `C->S 1789` was seen translated to 142, and **`S->C 157` carries 1 row of 87 B** where the frozen corpus had 0 — 87 is `23 + 64n` at n = 1, i.e. `ShopBuyItem_ACK` with one item in the OK list, not the 6-byte `ShopBuyItemFail_New` (the arithmetic and its limits are in the 14.2 report's new §14). **Not 6.** The step-7–13 question stopped being an inference when the bodies arrived: 14.6 §3 decodes **all 55**
retained purchase requests against the handler's own offsets (56-byte records, `sellItemNum` at record offset 52,
`ShopHandle.cs:30-39`) and reads the answers back — 49 frames of 87 B, 1 of 99 B and **5 of 6 B**, the last being
`ShopBuyItemFail_New.cs:13-23` writing one Int32 reason, and three of those five carry
`eShopFailed_REASON_NO_RENWAL_SHOP_ITEM_INVALID_COUNT` (37), the limit refusal, each within ~1 ms of a
`not enough limit count` line in the Agent Error log. So "the enforcement path has never rejected a purchase"
is **falsified** (14.6 §1 correction 1), the item and the reason are known per sell number (`D-buy`,
`D2-outcome`), and what remains unmeasured is the *currency* effect and the `ret` codes inside the procedures —
which need the read-only DB ask `SHOP-LIMIT-1`, not a capture. |
| **14.3 — Farm / Public Park** | **A measured refusal, with one demand shipped for a different system.** No farm or park pair was taken: `RX 1192→1122` would evict `RX 1614→1192` (combination-shop item detail) and `RX 1122→455` (competition-event player count), and **both of those translate on 25 of the 34 captured connections today** — 22 of 31 when the lobby census was pinned — and it would additionally throw the `OpcodeRxResolver` chain invariant — measured by replaying the shipped walk with the farm pair seeded, not argued. The client's `1222 PARK_ROOM_LIST_REQ` / `1455 MAKE_PARK_ROOM_REQ` have no server-side counterpart and no manifest row at 1455, so there is nothing to demand. What *was* written in this increment is the unrelated per-item-attribute request the same census found dying in the catch-all (`RX 1967→1955`, [:94](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L94)). No handler, table, procedure or `FarmProtocol` sub-command was invented. | **4 + register-derived measurement**, reported as a refusal. **Levels 6–7 not reached and not claimed**: the farm entry flow has never reached stage 2 with this client, and §13's B-2/B-3/B-4 say what would be needed. |
| **14.4 — Daily Check-in** | One row: **`TX 197 → 1731`** ([:156](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L156)) — the attendance answer was leaving on the legacy number 197, which the R187237 client calls `GET_SERVERSETTING_INFO_CHANGED_ACK`, and now leaves on the wire its own CSV names `NEW_ATTENDANCE_GET_USER_INFO_ACK`. Everything else P4 asks about turned out to be **already implemented or blocked by data**: the claim path is reachable (via `PackedAckMap`, not a switch case — an earlier draft of this increment said it was dead, and check C16 now pins the correction), duplicate-claim prevention is the `PRIMARY KEY` + MySQL 1062 path, the claim and its item grants share one transaction with a rollback, and the reset is `DateTime.Today` with no timezone handling anywhere in the handler. **No reward value, group id, schedule date or table was invented**; `§8` of the 14.4 report is **None**. | **4 + 5 (runtime-observed) + compiled-code + register-derived measurement.** The 03:43 binaries were booted after this demand shipped, so the claim is now measured rather than predicted: `S->C 1731 → 197` with `mapping_applied=yes` on **3 connections** (census `A-demand-TX`) and `C-body/daily-checkin-ack` **3 frames of 10 bytes** — 14.6 §1 correction 2 and row F1. What an earlier draft of this document said ("wire 1731 still carries 0 rows") was a lookup done in the wrong register orientation, and the generator now derives its demand rows from `BroadTestMappingSet` itself so it cannot repeat it. **Not 6**: the panel's rendering, the day shown and whether a claim lands are the owner's to observe — and two data gaps (the missing `Logs/script/attendancerenewal` file and a shipped reward schedule that expired 2026-10-31) mean the answer may legitimately be an empty list even once the wire is right; the 10-byte frames are consistent with exactly that. |
| **14.6-A/B — the five live findings, stabilized** | One demanded TX pair (`TX 1408→716`, [:172](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L172)) and a new census instrument, `tools/gen_task14_live_findings_census.js` → `reports/Task14/evidence/Task14_live_findings_census.tsv` (158 rows), which is the first artifact in this campaign to derive its own demand rows from `BroadTestMappingSet` rather than restate them. It re-reads the owner's five findings as six root causes (A1 limit, A2 counter, B1 unequip persistence, B2 reply wire, C1 58018, C2 durability) and, in §1, **falsifies four statements** this campaign had published — the "never rejected a purchase" claim, the "no shop reply is observed" claim (a register-orientation error, now structurally impossible), "14.1 routing repaired end to end" and the 85853/109687 account-vs-character provenance claim. No handler, serializer, procedure, table or reward was changed. | **4 for the B2 repair, and deliberately not 5** — the pair is compiled and Resolver Verified (`Tx.Resolve(1408)=716` asserted as A12 of the 14.1 suite) and the Release build carrying it is the 22:18:55 one, which **has never been booted**, so rung 5 is not available to it; the defect it fixes is CAPTURE-OBSERVED (6 rows / 12 frames on 1408, `map=no`, 0 on 716) in a corpus that predates the repair. A1's enforcement is CONFIRMED, its data gap LIKELY behind `SHOP-LIMIT-1`; A2 is CONFIRMED as a serializer no-op and unfixed pending `SHOP-LIMIT-2`; B1/C2 are CONFIRMED in source with the fix gated on `DB-1`; C1 is CONFIRMED for 58018 and UNKNOWN for the other three items. **Nothing here is 6.** |
| **14.6-C — Shu transformation system** | **No production change.** The routing diagnosis was revalidated against current source (§7.1's five inherited claims all CONFIRMED, plus one material correction: the manifest already carries both Shu directions at [R187237OpcodeTable.cs:656](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L656) — they are *excluded*, not missing), the §7.5 trace was walked stage by stage, the collision was measured in both directions against the shipped walk, and the mirror showed that renumbering `eServer_CHANNEL_INFO_REQ`'s logical 1979 frees both Shu directions at RX 470→471 / TX 470→471 with **no** demand — with a negative control (815) proving the instrument would have caught a displacement. **Not applied**: it is a production edit to `Opcodes.cs:436` and the owner's to approve. | **Source Verified + Capture-Observed + Resolver-Verified diagnosis only.** Shu is **NOT closed**: §7.7's criteria score 5 UNKNOWN / 4 BLOCKED / **1 FAIL** (three shipped sites answer success without one) / 2 PASS / 1 SOURCE-ONLY / 1 CONFIRMED-as-not-satisfied, and 14.5 Events stays blocked because of it. |
| Task 14 evidence artifacts | `reports/Task14/evidence/Task14_1_inventory_stored_procedures.sql` — the four inventory procedures verbatim from the owner's schema dump, via `tools/gen_task14_1_proc_evidence.js`; `Task14_2_shop_wire_census.tsv` — 46 register-derived rows from the frozen 4,031-row / 29-connection corpus, via `tools/gen_task14_2_shop_census.js`; **the same generator's second output** `Task14_2_shop_wire_census_post_activation.tsv` over the **4,226-row / 31-connection** register as it stood when it was rendered (sha256 `8d55d572aca4…`), which is what §14 of the 14.2 report reads — the register has since grown to **4,804 / 34**, and §7 says plainly what that costs; `Task14_3_4_lobby_systems_census.tsv` — 42 subjects covering item attributes, the check-in round trip and all eleven farm pairs, via `tools/gen_task14_3_4_census.js`; and the new `Task14_live_findings_census.tsv` — 158 rows in 12 kinds (`A-*` demands, `C-body` decoded payloads, `D*` shop outcomes, `F-*` the whole Shu surface, `G-*` the limit-scope reads) over the **4,804-row / 106,196-frame** corpus, via `tools/gen_task14_live_findings_census.js`. Every header pins its input sha256, row count, connection count and span. | Reproducible from the dump / register; read-only, no account identifier. The `.sql` is **procedure definitions only, no table data and no credentials** (11 781 bytes; its header pins the dump's sha256 and the line each procedure was read from) — that is why it is committed while `database/` stays excluded by [.gitignore:64](file:///D:/TRTH_SERVER_20261028-main/.gitignore#L64) for being a 104 MB install input *with table data*, and why `tools/run_task14_1_acceptance.sh` can still read it: the file is the input to 14.1's stored-procedure checks, so leaving it out would ship a suite that is red on a fresh clone. Nothing from it was ever executed. `F-*` rows are cited by `kind / subject`, not by line, because a re-render moves the lines. |
| Task 14 acceptance suites | `tools/tests/Task14InventoryRoutingAcceptance.cs` + `tools/run_task14_1_acceptance.sh` (**72 checks** — A12/A13/A14 were added for the new TX demand and the reply-wire defect), the shop suite + `tools/run_task14_2_acceptance.sh` (**117 checks**, A 23 / B 16 / C 10 / D 14 / E 27 / F 11 / G 16) and `tools/tests/Task14LobbySystemsAcceptance.cs` + `tools/run_task14_3_4_acceptance.sh` (**105 checks**, A 16 / B 14 / C 24 / D 22 / E 21 / F 8) — sections A–F judging the shipped resolvers, profile factory and broad walk as the live connection would, and reading the login-only code (dispatch, `ItemHandle`, `ShopHandle`, `AttendanceHandle`, `PackedAckMap`, the shims, the serializers, `PacketWriter`) and the stored-procedure text as **text**, so a rename or a widened field turns a line red. **Section G is a different kind of section**: it re-runs the same generator over a newer register and refuses to let the demands be described as untested now that they are observed. All three runners supply the authorization flags the C# controls need. **Three existing assertions moved and three were added, all of them counts of demands or rivals — none was narrowed** (each is named with its line in 14.6 §7.2). | **All three compiled-source suites PASS**, but in two different ways, and the difference is the point: `run_task14_1_acceptance.sh` is green **end to end** (72 checks), while the shop and lobby runners are red at their **step 0** corpus guard and green at step 1 when run directly (117 and 105 checks, exit 0). §7.3 states why the two artifacts were left unpinned instead of refreshed to buy a green, and 14.6 §7.1 quotes all five sweep reds verbatim. |
| Two preserved guards repaired, not relaxed | increment-8 **T12** (evidence-widening) now names *both* shipped mapping sources and derives them from source, pinned to the compiled table's 470/470/165/164; increment-8 **T15** (capture bound) now states Task 14 §3's actual bounded claim by key **value**. | Green, each new branch proven able to fail in a temp mirror. |
| Three instrument holes closed | the scratch-dryrun runners delete their temp `exe` before compiling; increment-8 case 15 and increment-7 case 9 read `settings.ini` keys by name/value instead of by substring; `tools/explain_broad_mapping_walk.js` became the single require-able replay of the shipped walk so nothing re-implements the chain guard. | Green, plus the substring hole's cause is recorded (a comment at [bin/settings.ini:32](file:///D:/TRTH_SERVER_20261028-main/bin/settings.ini#L32)). |
| Stale mutation controls re-pointed | 5 controls of `tools/run_increment24_mutation_controls.sh` (C06/E02/E03/E04/E06) compared the **Increment 24** dry-run markdown, but the suite's `COMMITTED` pointer moved to the Increment 25 artifact in the previous increment, so the controls had drifted, not the checks. They now live only in `tools/run_increment25_mutation_controls.sh`, where all five bite. | `run_increment24_mutation_controls.sh` **23/23 ok**; `run_increment25_mutation_controls.sh` green. |
| The sweep itself preserved as a runner | `tools/run_task14_1_sweep.sh` executes every `tools/run_*.sh` in the repo, writes `RESULT <verdict> <path>` per runner plus the full transcript to `${TEMP}/task14_1_final_sweep.log`, and skips only itself (recursion) and the owner-excluded runner (SKIPPED). §7's table is its output, not a hand-tally. | Green; re-runnable by the owner. |

## 3. In progress

- **14.3 Farm / Public Park is closed as a refusal, and what is in progress is the decision it hands back.**
  The full trace, the eleven-pair census and the measured cost are in `Task14_3_Farm_Recovery.md`; the short
  version is that the farm request's own number is claimed twice over in the manifest the shipped walk keeps —
  `RX 1614→1192` (combination-shop item detail) and `RX 1122→455` (competition-event player count) — and both
  of those are **translating today**: 22 of the 31 connections when the lobby census was pinned, and re-measured
  against the current register as **25 rows / 25 connections each**, while the farm request itself arrives on raw
  1192 `map=no` on 25 rows / 25 connections. So seeding `1192→1122` as a demand evicts two working systems and
  additionally throws the `OpcodeRxResolver` chain invariant. That was replayed against the shipped walk, not
  argued — and the lobby suite's own step 0b still re-runs that replay on every sweep, reporting
  `kept=470->469` and `cost: 2 manifest row(s)`, which is what keeps the refusal tied to a measurement rather
  than to prose. What remains open is not a Qoder task: it is blocker **B-1** (the
  owner's choice between breaking a working system, moving the shop/competition pairs on evidence the captures
  do not give, or a live capture of the farm panel with the shop disabled) and **B-3** (the client's `1222` /
  `1455` park numbers have no server-side counterpart, and inventing a server enum is what Task 14 (2026-11-14)
  §1 `:36` forbids — "Do not invent missing protocol mappings" — and 2026-11-15 §2 rule 3 repeats as "Do not
  invent opcode mappings".
- **14.4's two data gaps are the same shape as B-1: source cannot supply them.** The reward schedule file
  `bin/Logs/script/attendancerenewal/essennewattendancereward.txt` has **no producer anywhere in the tree** —
  nothing in `AgentServer/` writes it — and the shipped starter configuration's schedule ends **2026-10-31**
  with its first ten days zeroed, so today's date resolves to no group id and `groupId <= 0) return false`
  refuses the claim. Both are recorded in `Task14_4_DailyCheckin_Recovery.md` §13 as owner-supplied data, with
  the parser's own line format quoted so the file can be written correctly, and with **no reward value invented
  here**. The wire now agrees: the check-in answer left on 1731 **three times, 10 bytes each** — consistent with
  an empty list, which is what the missing schedule predicts, so this bullet cannot be closed by a capture alone.
- **Shu (§7) — diagnosis finished, repair awaiting a decision.** `Task14_Shu_System_Recovery.md` §13 puts three
  options to the owner with their costs measured: **A** demand the Shu pair (displaces the live channel-info
  pair in either direction, 2 real observed `C->S` rows on 1811), **B** renumber `eServer_CHANNEL_INFO_REQ`'s
  agent-side logical 1979 → **1961**, which the walk mirror measures at RX 470→471 / TX 470→471 with both Shu
  directions kept and **no** demand at all (negative control 815 proves the instrument would have caught a
  displacement), or **C** keep blocking. Option B is a one-line edit to `Opcodes.cs:436` and it is the owner's to
  approve; whoever picks it also has to take the three fake-success sites with it, because a live test that runs
  against them tests a lie. In progress here means *ready and waiting*, not half-done.
- **The 22:18 binaries have never been booted.** This is the clause this document used to attach to the 03:43
  build, and the 03:43 build has since been booted twice and answered it — `RX 1967→1955` and `TX 197→1731` are
  each live on 3 connections. What is now unobserved is the one demand that only the 22:18 build carries,
  `TX 1408→716`: the corpus still shows 6 rows / 12 frames leaving on raw 1408 `map=no` and **0** on wire 716, so
  the B2 repair is compiled-but-unmet. The next authorized boot answers it the way section G answered 14.1 and
  14.2 — `S->C 716` should stop being 0 rows and `S->C 1408` should stop being produced by the agent at all.
- **14.2 steps 7–11 and 13 — closed as far as the wire goes, now gated on live data.** The owner's later
  sessions plus `ProtocolCaptureFullBody=true` produced **55 decoded purchase bodies**, and 14.6 §3 read them:
  50 successes and 5 refusals (3 carrying reason 37 and 2 carrying reason 4), with six sell numbers absorbing
  4–7 purchases each without ever being refused while 40644 was refused after its first. That promotes the enforcement question from "never
  reached" to **CONFIRMED working**, and turns the owner's complaint ("purchases past the monthly limit") into a
  specific data hypothesis: **a missing `EssenShopBuyLimitCount` row for the sell numbers actually on sale**,
  testable only by the read-only query `SHOP-LIMIT-1`. The currency deduction and the procedure `ret` codes are
  still not observable from packets. Task 14 (2026-11-14) §2 Priority 2's warning (`:174`, "Do not assume the
  purchase problem is caused by opcodes alone") — carried forward as 2026-11-15 §3.1's "Do not fix only the UI
  counter" (`:143`) — is
  now demonstrated rather than anticipated: routing was fixed first and the limit still misbehaves.
- **P5 live session (inherited Task 13 item, task #182).** The owner has run three since this document was last
  written (02:15:20 and the two on the 03:43 build). What remains behind it is the *reporting* half: nobody but
  the owner can say what the bag, the shop panel or the check-in panel showed, and whether an unequipped item
  now stays off. The written §12 procedures — bag rendering (14.1), the six-step shop check (14.2), the
  check-in walk (14.4), the unequip/relog check that separates B1 from B2 (`LIVE-1`) and the Lobby walk — are
  still the queue, now with one boot of the 22:18 binaries in front of them.

## 4. Not started

**14.5 Events** has had no reading at all — not a census, not a handler trace, nothing — and the task's own
header line is why: "BLOCK Task 14.5 — Events until Task 14 prerequisites are genuinely satisfied", restated in
§1 ("Do not start Task 14.5 Events") and again in §15. As of this increment the gate is *lower* than it was,
because §7's Shu system now has a full reading and it came back **NOT closed** (5 UNKNOWN /
4 BLOCKED / 1 FAIL on the fourteen criteria). Writing the events census first would be trading a hard blocker
for a soft one. What the next reader should know is that **this task contains no Events specification** — those
three lines are the complete set of Events references in it, so 14.5 arrives with no acceptance criteria of its
own and has to be worked in the shapes §10 and §12 do define: §10's shared-state list (Login / Inventory /
Equipment / Wardrobe / Shu / Private Room / Gameplay / Save-Load / Packet Serialization / Session State) with
"Determine whether the reported problems share a root cause" and "Do not fix one system by breaking another",
read through §12's phase sequence A–F. Its starting method is the one 14.2 and 14.3/14.4 used — enumerate the
manifest rows named for the system, measure both sides of each against the register, and only then decide
whether a number is a defect or simply unexercised — because 14.3 is precisely the increment where that method
*refused* a change the earlier reading had planned to make.

**14.4 Daily Check-in is no longer an open question, so §4 has nothing left in it but 14.5.** For the record,
the symptom it started from is the one this document used to carry here: the attendance request `C->S 1615`
(`NEW_ATTENDANCE_GET_USER_INFO_REQ`) answered on `S->C 197`, a wire the client CSV names
`GET_SERVERSETTING_INFO_CHANGED_ACK` and the register records with `mapping_applied=no`, while the request's
own logical resolves to **273 `AMBIGUOUS`** because two `Opcodes` members share that value
(`AGENT_OPCODES_ENUM_DUP_VALUE`). The two opcodes took **99.6 % of the rows and 98.9 % of the recorded bytes**
of the rotations measured before the owner's latest session, including **66,163 requests from one connection in
1,157 s = 57.2 requests/s** — a client hammering a question the server answered on the wrong wire. That pair is
now `TX 197→1731`, and the rest of P4 is measured, refused or blocked-on-data in `Task14_4_DailyCheckin_Recovery.md`.

Lineage comparison against the original sources is **NOT STARTED**, and the reason is a fact recorded once here
rather than re-litigated: no earlier-generation server source exists in this repository, so a lineage reading can
only be of this tree's own history, comments and version constants — which is what the 2026-11-14 document's
**§5 Source Lineage and Legacy Comparison** (`:402`) asks for and what its `:430` then allows: "If the original
source is not available, continue using the current repository and document the limitation. Do not stop the
entire task." The 2026-11-15 document says the same thing in two sentences that 14.6 cites daily — §1 `:52` "Use
the existing Legacy Server Source as the foundation" and §7.3 `:329` "Only implement behavior supported by Legacy
Source" — and it has no lineage section of its own, because in that numbering **§5 is Track B — Wardrobe /
Unequip**. Both pointers are therefore live, in different documents; §1 corrections 5 and 6 of the stabilization
report record the pairing so the next reader does not have to re-derive it.

## 5. Blockers

| ID | Blocker | Owner | Consequence until cleared |
|---|---|---|---|
| `LIVE-1` | A live Client session driven by the owner (Qoder does not automate the client or touch credentials). | Owner | Three sessions have run on the 03:43 binaries, and they closed several of the questions this row used to carry: `RX 1967→1955` and `TX 197→1731` are both runtime-observed, the check-in retry storm that motivated 14.4 is measurably gone (§1, and §7.6 of the stabilization report), `ATT-1`'s fail-closed refusal was seen in an Error log, and five shop refusals reached the wire with reason codes. **What still needs a session is level 6 — what the client rendered** — and the first boot of the **22:18** binaries, without which the newest shipped demand `TX 1408→716` has never been in front of a client. Hypotheses H2 (single-page bag reply) and H3 (the paged reply echoes the broadened `position`) stay undecided; no P3 verification either. |
| `BODY-1` | **Closed for the request half, reopened on the reply half.** This row used to say the *purchase request* layout was UNKNOWN because a 71-byte frame never divided into the parser's `8 + 56n`. The deployed capture now retains that body, and it decodes against the handler's own offsets (`ShopHandle.cs:30-39`) — all **55** retained requests, `sellItemNum` at record offset 52 (§3 of the stabilization report). What is genuinely un-published is the **record layout the R187237 client expects on wire 1681** (the buy-count reply): the CSV says `b4`, which names a field type, not a record. | A client-side capture of wire 1681 (ask `SHOP-LIMIT-2`) | Inventing a layout is what Task 14 §2 forbids, so `GetShopUserBuyList_ACK` stays a documented no-op and P2's "limit shown correctly" half is unmeasurable. The purchase path itself is no longer blocked by this row. |
| `CAPTURE-1` | Bodies do not survive a session. Measured on the five current-schema rotations: **106,196 frames / 43,029,442 bytes / 405.2 B per frame**, covering only six connections, because two ~7-minute logins ate 84.2 % of them — `89811caa-000001` 45,005 frames in 6 min 53 s and `190e7c4a-000002` 44,400 in 6 min 11 s. **87,863 of those frames (82.7 %, 25,084,942 bytes = 58.3 %) are the two attendance numbers alone**, i.e. ~110 frames/s and ~2.7 MB/min from one client asking one question, so an 8 MiB rotation fills in about three minutes and `ProtocolDumpKeepRotations=4` forgets everything else. | Qoder, as its own increment (task #201) | The 16:14–19:55 frames — including every purchase attempt before the 11-15 sessions — are unrecoverable. Needs a per-(direction, opcode) row budget, keeps schema v4 and fail-closed redaction, and needs its own acceptance suite. **Its severity just dropped by itself:** the hammering was the check-in defect, and the repair that stopped it (§1, `LIVE-1`) is in every build from 03:43 onward — the three post-repair connections contributed 3 + 3 = 6 attendance frames between them. A future session now retains what it did without new tooling; the budget is still worth building for the sessions that ask a lot legitimately. |
| `ATOM-1` | No atomicity across the items of one purchase: the handler loops the list and opens its own `MySqlConnection` per item ([ShopHandle.cs:93-95](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L93), [:425-436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L425)), no `MySqlTransaction`. | Owner ruling (a transaction wrapper is a reviewed change) | The P2 requirement *"no duplicate purchases or currency deductions"* cannot be answered from source alone; the only guards present are inside the procedures plus the `Duplicate entry` reconciliation at [:466-479](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L466). |
| `REDACT-1` | Account identifiers reach the log unmasked: `grep -rn 'Log\.' AgentServer --include=*.cs \| grep UserID` = **51 lines in 18 files**, 7 already through `CaptureRedactionPolicy.RedactAccount`, **44 not**, 3 of them in the shared catch-all at [LobbyUnhandledHandle.cs:205](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs#L205). | Owner ruling | Recorded, not edited: rerouting a line every system shares is a redaction change, not a shop fix, and belongs to neither 14.2 nor 14.3. |
| `ENTRY-1` | `ENTRY_SYSTEM_SHOP_SCHEDULE_REQ` (C->S 1117, asked by 25 connections, still `mapping_applied=no`) has **no implementation** — only a stub serializer that emits `openFlag = 1` and an end stamp 50 years out. | Owner decision | Deliberately **not demanded**: answering "is the shop scheduled to open" with "open, never closes" is a fake success response, which §2 rule 9 forbids. Recorded as NOT IMPLEMENTED (stub only). |
| `428-1` | C->S 428 is sent by 25 connections in the current register, the client CSV names no packet at 428, and the manifest has no row whose raw value is 428. | Owner's live session | It is the *logical* of the couple ACK the RX 1789 demand displaced. Recorded, not mapped — naming an unnamed request is what §2 rule 3 forbids, and what the 2026-11-14 document's §1 `:36` forbids in the same words. |
| `FARM-1` | Wire **1192 is claimed by two systems at once**: the client's farm request arrives on it untranslated (**25 rows / 25 connections** of `C->S raw 1192 map=no`), while `RX 1614→1192` (combination-shop item detail) and `RX 1122→455` (competition-event player count) are the kept pairs that *use* those numbers and translate on **25 of the 34** connections today (`C->S raw 1614 map=yes` 25/25 and `raw 1122 map=yes` 25/25). Taking the farm pair evicts both and throws the resolver's chain invariant — measured by replaying the shipped walk, not predicted. | Owner ruling (14.3 B-1) | No farm mapping exists and none was written. The three ways out are the owner's choice: accept a broken shop/competition path, produce capture evidence that the client sends those two on other wires, or capture the farm panel with the shop disabled. |
| `PARK-1` | The client's park numbers `1222 eServer_PARK_ROOM_LIST_REQ` and `1455 eServer_MAKE_PARK_ROOM_REQ` have **no server-side counterpart**: no `Opcodes` member and no manifest row carries 1455 in either position, and 1222's outbound projection belongs to an unrelated wedding system. | A mapping *source*, not a mapping decision (14.3 B-3) | Park cannot be routed at all. Writing a server enum for a number the Agent has never defined is forbidden by §2 rule 3 — and, for the 14.3 report that recorded the refusal, by the 2026-11-14 document's §1 `:36` — so this waits for a newer reference build or the owner's confirmation that the park rides the farm packet. |
| `ATT-1` | `AttendanceHandle.cs:83-89` reads the daily reward schedule from `bin/Logs/script/attendancerenewal/essennewattendancereward.txt`, and **that file does not exist in this deployment** — nor does any producer of it: nothing under `AgentServer/` writes to `Logs/script/attendancerenewal`. | Owner data (14.4 C-1) | The handler logs `NewAttendance schedule missing: {Path}` and refuses the claim. The panel can show state but nothing can be claimed until the owner supplies the file; its line format is quoted from the parser in the 14.4 report, and **no group id was invented to create one**. |
| `ATT-2` | The shipped starter configuration's own schedule (`database/…starter….sql`, read as text, executed never) spans **2026-03-01 … 2026-10-31** with the first ten days zeroed, so for today's date `int.TryParse` yields no group id and `groupId <= 0) return false`. | Owner data (14.4 C-2) | Even with a correctly addressed reply, R187237 has no reward to be given for the current date. Both governing documents forbid inventing one, in different words: the 2026-11-15 §9 Track F (`:467`) "Do not create reward schedules or invent Reward IDs" with §2 rule 10, and the 2026-11-14 §2 Priority 4 (`:247`) "Do not guess the newer reward schedule or invent reward values" followed by its own fallback (`:265`) — "If newer reward definitions are unavailable, implement only the verified compatible system and document the missing configuration rather than inventing rewards". Nothing was invented, so the configuration is documented as missing, which is exactly what that sentence asks for. |
| `SHU-1` | The Shu transport opcode cannot be routed without displacing a live pair. `C->S raw 1979` arrives on **3 connections** and `S->C raw 850` leaves on **30**, both with `mapping_applied=no`; the manifest rows that would fix it (`R187237OpcodeTable.cs:656`) collide in *both* directions with `eServer_CHANNEL_INFO_REQ`, which is logical **1979** at `Opcodes.cs:436` and therefore owns the same key. Three options are costed in §13 of the Shu report: **A** demand the Shu pair (evicts a pair with 2 real observed frames), **B** renumber the agent-side *logical* 1979 → 1961 and let both Shu directions keep themselves — mirror-measured `RX 470→471 / TX 470→471`, no demand, no displacement — **C** keep blocking and capture more. | Owner ruling | Nothing was applied: Task 14 §7.5 says "never bypass a collision" and §2 forbids expanding the authorization. This is the row that keeps **14.5 Events** blocked. If **B** is approved, §11's three fake-success sites get fixed in the same increment first, because a live test that follows them would be answering a lie. |
| `SHOP-LIMIT-1` | A1's remaining half is live data. The starter dump's `essenshopitemselllist` runs 22–17103, and the census comparison finds **19 of 22 live sell numbers absent from that starter data**. | Owner: one read-only `SELECT` (tables/columns named from the starter `CREATE TABLE` text, not guessed) | Task 14.2 "purchase limit" stays LIKELY rather than CONFIRMED. Enforcement itself is proven — 3 refusals with reason `37` and 2 with reason `4` reached the wire — so this asks which limit rows exist, not whether the code works. |
| `SHOP-LIMIT-2` | The buy-count reply on wire **1681** has no published record layout: the CSV says `b4`, which names a field type, not the record, and no retained frame carries one. | Owner: one capture from a working client, or the client's struct | A2 (`GetShopUserBuyList_ACK.cs:12-19` discards the counts it is handed, 53 identical payloads on the wire) is a proven defect with **no** code change, because writing a serializer here would mean inventing a layout. |
| `DB-1` | Two halves, both owner-only. (a) Reading anything about `usp_getCharacterAvatarItem` beyond its stored text requires executing it. (b) The repair B1/C2 need is a **write-scope** change: `usp_item_Off` / `usp_item_On` / `usp_alchemist_repairItem` write `tblAvatarUser` only (SQL:40469, SQL:40532-40543, SQL:15172) while the list reads the union of both ownership tables (SQL:30758-30820) and the guard accepts either (SQL:37102-37103). | Owner | (a) Row counts and the `fdUsing` filter's real effect are quoted from the procedure body, not measured. (b) Task 14 §2's **Database Safety** subsection is what turns this into an ask rather than an edit — "prepare an evidence-backed migration and rollback proposal, then wait for explicit owner approval" — and §8 item 11 is that proposal's scope. No DDL, no data change, no procedure execution has happened, and the rollback-bearing SQL is deliberately **not drafted** until the owner rules which ownership table is authoritative: drafting it against the wrong one is the guess §2's "Never guess table or column names" forbids. |
| `T13-22` | `tools/run_increment22_mutation_controls.sh` is **not run at the owner's instruction**. Its A2/A3/X9 controls still mutate text that no longer exists in the shipped tree (`grep -c` over `git show HEAD:` of the three targets returns 0 for each), so it cannot go green as written. | Owner ruling | Reported as SKIPPED, never as passing. Either the exclusion is lifted so the three controls can be re-pointed and verified, or the runner is retired in favour of the Increment 25 equivalent that already covers the same rules. |
| `INI-1` | `bin/settings.ini` is gitignored, so every deployment switch (both translation gates, the broad-table switch, the capture keys) lives outside version control and is not restored by a checkout. | Owner | A machine rebuild silently returns to compiled defaults — and the compiled default of `EnableBroadSystemMappings` is **false**, so every 14.1/14.2 repair is off until the ini says otherwise. Already recorded as a durability gap in the Task 13 log. |

## 6. Build status

Two Release builds are in play, and keeping them apart matters because they carry different demand lists.

`MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release` → **exit 0**, 0 errors, no new warnings
(123 pre-existing legacy field/enum warnings — CS0169 55, CS0414 24, CS0649 21, CS0219 9, CS0618 6, CS0661 4,
CS0660 4, counted from the full build transcript rather than a tail of it, and **none** in a file this task
touched), **2026-11-15 22:18:55** Thailand (transcript `%TEMP%/build_task14_6.log`); executable output timestamps fall within that build,
not at one identical second (`bin/AgentServer.exe` 1,684,992 bytes at 22:18:55; RoomServer at 22:18:59),
and `tasklist` reports no server process at the recorded check.

The **03:43** build (`%TEMP%/task14_3_4_rebuild.log`, 30,674 bytes) is the one the owner has actually run, twice
(boots `20261115_083013`, 2 connections, and `20261115_122736`, 1). Its demand list had **9 rows**; the 22:18
build's has **10** (`RX 3 / TX 7`), the difference being `TX 1408 → 716`. So every runtime observation in this
document is an observation of the 03:43 set, and exactly one shipped pair — the newest — has never been in a
booted binary.

Nothing below is an observation of the 22:18 binaries running; it is compiled state, read back out by
`tools/post_build_gate_probe.ps1` and by the resolvers themselves inside the acceptance suites:

- authorized set **RX 5 / TX 3**, gates `EnableRxTranslation=True`, `EnableTxTranslation=True`, and
  `profile.Create(…, false, false)` still yields exactly 5 / 3 with `Disabled.Tx.Count = 0`;
- broad table **RX 470 / TX 470**, manifest rows excluded by the chain guard **RX 165 / TX 164**, and
  **0 approved pairs displaced by the broad table**. `tools/explain_broad_mapping_walk.js` on the current source
  reports `manifest rows=735 nonIdentity=634`, `RX kept=470 excluded=165 (dupKey=7 chain=165) demanded-seeded=3`,
  `TX kept=470 excluded=164 (dupKey=10 chain=164) demanded-seeded=7`. The populations did **not** move when the
  tenth demand was added: each demand converts one refusal into a keep and drops exactly one rival, so the
  totals stay 470/470 by construction, and `dupKey=10` (was 9) is the tenth rival showing up as a duplicate key
  rather than as a smaller kept set;
- `Rx.Resolve(1456)=345`, `Tx.Resolve(1071)=1544`, `Rx.Resolve(217)=716` from the binaries, and all ten demand
  rows read back out of the compiled resolvers in the acceptance suites: `Rx.Resolve(810)=80`,
  `Rx.Resolve(1789)=142`, `Rx.Resolve(1967)=1955`, `Tx.Resolve(1435)=1438`, `Tx.Resolve(971)=1913`,
  `Tx.Resolve(778)=1623`, `Tx.Resolve(171)=1937`, `Tx.Resolve(1335)=1727`, `Tx.Resolve(197)=1731`,
  **`Tx.Resolve(1408)=716`** — the last one asserted by name as check A12 of the inventory suite at
  [tools/tests/Task14InventoryRoutingAcceptance.cs:315-320](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14InventoryRoutingAcceptance.cs#L315),
  with A13 proving the displaced rival `716` is no longer a TX key and A14 proving the request side
  `118 → 1956` is untouched — plus the purchase answer path `Tx.Resolve(656)=157`. Two of the displaced rivals
  are pinned resolving to themselves (`Tx.Resolve(2021)=2021`, `Rx.Resolve(685)=685`), which is how the suites
  prove a drop actually happened rather than a pair quietly coexisting. The refused farm request still
  passes through: `Rx.Resolve(1192)=1192` — the resolver's own verdict, not a choice, and unchanged by this
  increment;
- **capture configuration, stated as two different facts.** Compiled defaults in `Conf.cs` are
  `EnableBroadSystemMappings=false` (`:234`), `ProtocolCaptureFullBody=false` (`:242`),
  `ProtocolCaptureMaxBytes=65536` (`:249`). The *deployed* `bin/settings.ini` overrides all of them:
  line 52 `EnableBroadSystemMappings=true`, line 40 `ProtocolCaptureFullBody=true`, line 41
  `ProtocolCaptureMaxBytes=65536`, line 29 `ProtocolDebug=true`, lines 42–43
  `ProtocolDumpMaxFileBytes=8388608` / `ProtocolDumpKeepRotations=4`. That is why 106,153 of the 106,196
  retained frames carry a full body, and it is why `tools/post_build_gate_probe.ps1`, which prints the compiled
  `Conf` values, must not be read as a description of the deployment — it is a description of a checkout.
  `INI-1` is the durability consequence.

Build success is not treated as compatibility: Task 14 §1 says the goal is "to make existing systems function
correctly, not merely compile the server or enable opcode routing", and §11 answers it with the ten-step
per-change checklist and the six-level ladder, and the compiled-state rows above are the evidence instead. The runtime facts in this report are the ones the owner's own sessions left in the retained
register and dump, and §1 records which of them came from which build.

## 7. Test status

The post-rebuild sweep ran to completion (`bash tools/run_task14_1_sweep.sh`, finished 2026-11-15 22:45
Thailand, transcript `%TEMP%/task14_1_final_sweep.log` 414,251 bytes): **42 runner verdicts — 35 PASS, 5 FAIL,
2 SKIPPED, 0 unexplained reds**, with the per-runner table and each refusal quoted verbatim in §7.1 of
[`Task14_Live_Findings_Stabilization.md`](Task14_Live_Findings_Stabilization.md). Three of the five reds are
red-by-design and refuse because they pin the **pre-Increment-25** state they were written against —
`tools/run_increment22_scratch_dryrun.sh`, `tools/run_increment24_scratch_dryrun.sh`,
`tools/run_increment24_validation.sh`. The other two are the two Task 14 step-0 **corpus guards**
(`run_task14_2_acceptance.sh`, `run_task14_3_4_acceptance.sh`), which refuse because the deployed register grew
from the 4,226 rows their pinned census records to 4,804; they were deliberately left red rather than refreshed
(§7.3 of that report), and both go green at step 1 when the suite is run directly. The two SKIPPED are
`tools/run_increment22_mutation_controls.sh` (the owner's standing exclusion — `T13-22`, never reported as
passing) and `tools/run_task14_1_sweep.sh` itself (running itself would recurse). All three Task 14 suites pass
against the shipped source: **14.1 = 72 checks**, **14.2 = 117 checks**, **14.3/14.4 = 105 checks**. The tally is
`LC_ALL=C grep '^RESULT' … | awk '{print $2}' | sort | uniq -c` over the transcript, which counts verdict lines
only — one further `RESULT: 89 PASS / 0 FAIL` line in that log is the increment-7 suite's own internal check
tally, printed immediately before its `RESULT PASS`, and is not a verdict.

Because "no test was weakened" has to be checkable rather than asserted: this increment moved **three existing**
assertions and added **three**, all of them counts of demands in the table the change edited, plus the new pair's
own checks — `Task14LobbySystemsAcceptance.cs:306` (A13 `dtx.Count` 6→7) and `:795` (F07 `demandRows` 9→10),
`Task14ShopPurchaseAcceptance.cs:291` (A12 6→7), and three new checks A12/A13/A14 at
`Task14InventoryRoutingAcceptance.cs:315-320`. No expectation was loosened, no corpus number in an existing
assertion was changed, and the demand counts still mean "and no more".

Delivery recheck on 2026-11-16 reproduced inventory **72 PASS** and the direct shop/lobby suites
**117 / 105 PASS**, without claiming their full runners pass the corpus guards. The new live-findings census
matches a temporary regeneration after excluding only `generated=`. Logs and the correction from "every request
is kind 4020" to **54 kind 4020 / one kind 4012** are recorded in stabilization §7.7. No runtime setting,
server process, database record or old pinned census was changed by the recheck.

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

1. **Live session (`LIVE-1`)** — what remains now needs the **22:18** binaries specifically, because that is
   the only build carrying `TX 1408→716`. Three sessions have already run on 03:43 and closed a great deal: the
   check-in reply is observed on 1731 and the retry storm is gone, the attendance claim refusal is in an Error
   log, five shop refusals reached the wire with reason codes, and 24 `usp_item_On` refusals were temporally attributed to item 58018.
   The open procedures are §12 of the 14.1 report (bag rendering, and the unequip → **relog** half that separates
   B1 from B2 — the answer must be seen arriving on wire 716), §12 of the 14.2 report (the six shop checks,
   ending on the answer arriving on S->C 157 and the four replies on 1913/1623/1937/1727), the two untested 14.4
   steps (legacy 2298/2299 round trip, and the server-setting behaviour the displaced rival used to own), and the
   Lobby walk. It needs the owner's Client only.
2. **The eleven rivals the ten demands displace.** Each is a configuration-selected-table change, not an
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
   | `TX 1623→1570` | `STRENGTHEN_PURIFY_ITEM_FAILED_ACK` | `TX 778→1623` | 0 (S->C logical 1623) |
   | `TX 1937→754` | `DRAGON_ALCHEMIST_UNIT_BONUS_NOTIFY` | `TX 171→1937` | 0 (S->C logical 1937) |
   | `TX 1585→1335` | `CLIENT_WEB_PAGE_URL_REQ` | `TX 1335→1727` | 0 (S->C 1585) |
   | `RX 1793→1967` | `ONEDAY_MISSION_GET_USER_MISSION_FINISH_COUNT_ACK` | `RX 1967→1955` | 0 (C->S 1793) |
   | `TX 2021→197` | `GET_SERVERSETTING_INFO_CHANGED_ACK` — the R187237 CSV calls 2021 `FATIGUE_RECV` | `TX 197→1731` | 0 (S->C 2021) |
   | `TX 716→217` | `GET_SERVER_TIME_REQ` | `TX 1408→716` | 0 (S->C 716) |

   The key side is the number that decides whether a pair can fire at all, and in all eleven cases it has
   never appeared in the register — re-measured row by row against the current 4,804-row / 34-connection corpus,
   not carried over from the 4,226-row / 31-connection one the first eight were chosen against. That is what
   made the rivals spendable. Stated with equal care, the *value* side is not uniformly empty: six rivals emit a
   number that does carry traffic — C->S 810 = 25 rows / 25 connections, 4 of them now translated, which is the
   14.1 bag demand working; C->S 428 = 25 rows, the unnamed request behind `428-1`; S->C 971 = 21 rows and
   S->C 1335 = 3 rows, both shop replies leaving un-translated, i.e. the defect the demands repair;
   C->S logical 1967 = 18 rows, the one-day-mission request `RX 1967→1955` re-addresses; and S->C raw 197 =
   22 rows / 22 connections. In all six the traffic is carried by the **demand**, not by the rival named in the
   first column: every one of those frames arrives `map=no`, the number stamped by the packet itself, so none of
   them was produced by the displaced pair — which is why E13 could call the check-in displacement a move of no
   observed frame. The eleventh rival is cleaner than its "0" suggests: `TX 716→217` spends outbound wire 217,
   and 217 appears **0** times as an S->C number in the register — its 28 rows are all C->S, the *request* side
   of the same number, resolved by the RX map this set does not touch. Each drop is named at its demand in
   `BroadTestMappingSet.cs`, and both earlier censuses carry **both sides** of every rival wire
   (`Task14_2_shop_wire_census.tsv` / `…_post_activation.tsv` for the first eight,
   `Task14_3_4_lobby_systems_census.tsv` for `RX 1793→1967` and `TX 2021→197`), so the key-side / value-side
   distinction is re-derivable rather than asserted; the newest rival is re-derivable from the register by the
   two counts quoted in this paragraph.
3. **`SHU-1` — the Shu decision, and it is the one that gates Task 14.5.** §13 of
   [`Task14_Shu_System_Recovery.md`](Task14_Shu_System_Recovery.md) offers three exits and this campaign has
   measured the cost of each: **(A)** demand the pair, which spends the live channel-info mapping in *both*
   directions, so this session refuses it; **(B)** renumber `eServer_CHANNEL_INFO_REQ`'s agent-side logical
   1979 → **1961** at
   [AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L436),
   which the mirror shows frees both Shu directions with **no** demand at all and moves the broad walk from
   470/470 to 471/471 — a production edit to a constant the owner's client agreement may care about, so it is
   **not applied**; **(C)** keep Shu blocking, which keeps 14.5 blocked. 1961 is not an invented opcode: the
   generator searched from 1900 for the first number simultaneously undeclared in `Opcodes.cs`, absent from the
   manifest, and unused as a wire number anywhere in `csv/trgame_unpacked_opcode.csv`. No exit makes Shu
   *verified* — §7.7 still scores 5 UNKNOWN / 4 BLOCKED / 1 FAIL — this only unblocks the routing half, and if B
   is chosen the three fake-success sites must be fixed in the same increment first.
4. **`REDACT-1`** — whether the 44 unmasked `Log.` account lines, including the 3 in the shared catch-all,
   should be routed through `CaptureRedactionPolicy.RedactAccount`.
5. **`CAPTURE-1`** — permission to change the dump instrument (per-(direction, opcode) row budget, task #201)
   so that bodies survive a session; its severity dropped this increment (the shop bodies that do survive decode
   55 of 55), but `BODY-1`'s reply half still cannot be closed by any later increment without it.
6. **`ENTRY-1` / `ATOM-1` / `428-1`** — three rulings recorded in §5 and in §13 of the 14.2 report; each is a
   decision to implement or not implement, not a defect to fix blindly.
7. **`T13-22`** — a ruling on the excluded runner.
8. **`INI-1`** — whether the deployment ini should gain a tracked template, given that the compiled default of
   the broad-table switch is false.
9. **`ATT-1` / `ATT-2` — two reward-data asks, not two code asks.** 14.4's claim path is implemented and
   reachable; what it needs to be *completable* is (a) the schedule file the handler reads
   (`bin/Logs/script/attendancerenewal/essennewattendancereward.txt`, absent, with no producer in this tree)
   and (b) rows for the current month, because the starter configuration shipped in `database/` ends
   **2026-10-31** and zeroes its first ten days. Task 14 §9 Track F forbids creating a reward schedule or
   inventing a Reward ID, rule 10 of §2 forbids fake rewards, and §2's Database Safety subsection forbids
   writing to the owner's database — so both are owner inputs, not gaps this session may fill. The parser's
   line format and the two
   tables it reads are quoted in §4f and §3 of the 14.4 report so the owner can supply the data without this
   session guessing at it.
10. **`SHOP-LIMIT-1` / `SHOP-LIMIT-2` — two owner-supplied inputs, no repository change.** A read-only
    `SELECT` over the live `EssenShopItemSellList` / `EssenShopBuyLimitCount` rows for the sell numbers the
    owner actually bought, and one capture (or the client's own struct) of a wire 1681 payload. Neither is a
    code decision; A1's live-data half and A2's serializer fix are both gated on them, not on this session.
11. **`DB-1` — the campaign's database proposal, and it is not executed.** B1 and C2's repair is a
    *write-scope* change: `usp_item_Off` writes `UPDATE tblAvatarUser … fdUsing = 0` and nothing else
    (SQL:40469), `usp_item_On`'s two writes are the same single table (SQL:40532-40543), and
    `usp_alchemist_repairItem` (SQL:15172) carries that same asymmetry — both of its `fdExpireDateTime` writes
    hit `tblAvatarUser` (SQL:15239, SQL:15249). Meanwhile the bag list reads the **union** of both ownership
    tables (SQL:30758, UNION at SQL:30810-30812) and the guard `usp_hasUserItem` passes a row from **either**
    (SQL:37102-37103). Every one of those line numbers is into the owner's starter dump
    `database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql`, read as **text**, never executed,
    and that file is gitignored — which is why the read-side half of the evidence lives committed at
    `reports/Task14/evidence/Task14_1_inventory_stored_procedures.sql` (its four procedures come from
    `bin/database/tr_game_db_utf8mb4.sql`, a different dump, and none of them is a writer). Task 14 §2's
    Database Safety rule is what turns the scope finding into a proposal awaiting approval rather than an edit:
    no DDL, no data change and no procedure execution happened or is asked for here, and the rollback-bearing
    SQL is deliberately **not drafted** until the owner rules which ownership table is authoritative — writing
    it against the wrong one would be the guess §2's "Never guess table or column names" forbids.
12. **A second database question is open, and it belongs to Shu, not to 14.1-14.4.** §13 action 3 of
   [`Task14_Shu_System_Recovery.md`](Task14_Shu_System_Recovery.md) asks the owner whether the write-on-login
   behaviour (`EnsureCurrentShuSelected` and the `ClampShuStatusValues` UPDATEs) is intended legacy behaviour or
   an earlier emergency patch whose correct home is a `usp_shu_*` procedure. If the latter, that is a DB
   proposal requiring approval, not a code edit, so it is recorded and not attempted.
13. Everything else stays as the four §8 sections said: §8 of the 14.1 report is **None**, §8 of the 14.2 report
    is **None**, §8 of the 14.3 report is **None** and §8 of the 14.4 report is **None**. `DB-1` and the Shu
    question above are the only two exceptions, both raised by 14.6's readings rather than by those four
    priorities, and both are asks — §2's Database Safety rule and §7.6's "Database access remains READ-ONLY"
    keep the no-database-change default for 14.5.

---

*Written under Task 14 §7 — *Required Deliverables* in the 2026-11-14 document, whose §7 `:509` names this exact
file — and under §14 *Required Reports* of the 2026-11-15 document that governs 14.6. Does not claim the project
is playable: R187237 reaches the Lobby as far as a live
session can prove; the bag, the shop, the item-attribute request and the check-in reply are **routed** at the
compiled level, and three owner sessions have since been measured carrying traffic on them — including the
check-in answer arriving on wire 1731 on 3 connections where the same client had previously re-asked **22,377**
and **21,553** times. That is a capture observation, not level 6, and not a claim that any panel rendered: no
wardrobe opening, completed in-client purchase, farm entry or check-in claim has been confirmed by the owner's
live report; the 50 successful purchase replies above are packet evidence only. Shu is **not** closed and
Task 14.5 stays blocked behind the `SHU-1` decision; the farm stays un-reached by a measured refusal that
Task 14 (2026-11-14) §1 `:37`-`:38` forbids papering over — "Do not replace existing systems with simplified mock
implementations", "Do not silently remove legacy functionality to make a test pass" — and that the 2026-11-15
document's §8 Track E `:436`-`:437` repeats as "Do not: … Invent alternate Farm opcodes … Fabricate Farm
responses", not by an omission.*
