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

Delivery state: branch `master`, production commit **`f928261`** (Task 14.7's Shu repairs and 14.8's four demands),
whose documentation close-out is `33365aa`. **Task 14.8-B — the Owner's two BUGs — is uncommitted as this document
is written**: **22** tracked files modified, of which exactly **5** are production C# under `AgentServer/`
(`BroadTestMappingSet.cs`, `MyRoomHandle.cs`, `CubeHandle.cs`, `ShopHandle.cs`, `Account.cs` — **92 insertions / 20
deletions**), the rest being the acceptance sources, the two regenerated censuses, the hazard register and the three
priority documents; no new deliverable file was added this round, and `git status` still carries the same 5
pre-existing untracked paths (`csv/R187506/`, `md/`, 3 Task 12 reports) that predate it and were left alone. The
round ships as two commits — production, then documentation and evidence. Release was rebuilt 2026-11-18
**06:47:11** Thailand (exit 0, 0 errors / 123 legacy warnings, AgentServer **1,681,408** bytes), and `tasklist`
reports no AgentServer / RoomServer /
LoadBalanceServer / RelayServer / CommunityAgentServer process **as this is written**. **The 06:47 binaries have
been booted — by the Owner, not by this increment**: 07:00:10 Thailand
(`Error/20261118_070010_Agent.log`, connection `676cbb79-000001`, 188 first-seen tuples from 07:01:44.428 to
07:04:17.049), and the *previous* build of the same round — **03:29** — was booted at 04:19:52
(`Error/20261118_041952_Agent.log`, connection `34e75466-000001`, 199 tuples). Those two sessions, not any run of
mine, are what the runtime facts below observe. Before them the owner's last boot was the 2026-11-16 **15:08:55**
set (AgentServer 1,680,384 bytes).

The corpus has grown again since the 14.6 writing, on the owner's 11-16, 11-17 and 11-18 sessions: **7,205 register
rows / 47 connections** (newest first-seen tuple 2026-11-18T00:04:17.049Z = 07:04:17 Thailand, from the Owner's boot
of this round's checkpoint binary). Earlier
renders of this paragraph measured 6,617 rows / 44 connections, 6,818 / 45 and 7,017 / 46; those figures are kept where the
census that carries them was written, and every count quoted below was re-measured against the current register.
Two instrument cautions
survive from 14.6 and still govern every number in this document: the register is a
**first-seen** table — `timestamp_utc` never updates for a repeated tuple — so its newest row is the last *new
combination* seen, not the end of a session; and the outer login numbers 2, 8, 9, 10 are also
`eShuProtocol` *inner* values, which only the packet body (`52-03-…`) tells apart. The single largest change is
that the Shu transport pair is **no longer unmapped**: `C->S 1979→850 mapping_applied=yes` and
`S->C 1979→850 mapping_applied=yes` are each recorded on **9 connections**, 2026-11-16 09:47:16Z → 19:43:04Z,
while the pre-routing shapes stop on 2026-11-15. What the same corpus measures against that is
`F-answer` of the census: **12 of 49** captured Shu requests are followed by an S->C frame on that wire within one
second and **37** are followed by nothing at all.

---

## 1. Current priority

**Task 14.5 — Events (P5) stays BLOCKED under the task's header and §1; unresolved Shu (§7) is one prerequisite, not the only gate.** The gate is the task's
own header line — "Priority: BLOCK Task 14.5 — Events until Task 14 prerequisites are genuinely satisfied" —
restated in §1 as "Do not start Task 14.5 Events" and in §15's status block as "Task 14.5 Events remains BLOCKED
until Task 14 prerequisites are genuinely satisfied". §12 sequences work by phase (A Evidence Review through
F Owner Live Test Preparation), not by priority number, so the prerequisites are the tracks themselves: §4 shop,
§5 wardrobe, §6 equipment/durability, §7 Shu, §8 farm/park, §9 check-in. Where the four tested ones now stand,
in one line each: **14.1** shipped, and every demand it carries is now runtime-observed — the bag request
`C->S 810→80` on 13 connections, its reply `S->C 1438→1435` on 13, the per-item attribute request on 11, and the
*second* routing defect found in 14.6 (the wardrobe answer was leaving on 1408, a number the client assigns to
Rainbow League) now closed at the same level: `TX 1408→716` answers on **5 connections** since
2026-11-16T09:55:03Z, while the 6 pre-repair `1408→1408 map=no` rows stand as history; **14.2** shipped and
runtime-observed, its purchase request now retained on **77** frames all decoding against the handler's own
offsets, so its remaining half is a live-data question (`SHOP-LIMIT-1`), not an opcode question
([`Task14_Live_Findings_Stabilization.md`](Task14_Live_Findings_Stabilization.md) §3); **14.3** is closed as a
*measured refusal* — taking the farm request's number would evict pairs that are translating today, and the
client's two park numbers have no server-side counterpart at all
([`Task14_3_Farm_Recovery.md`](Task14_3_Farm_Recovery.md), blockers B-1 and B-3); **14.4** is shipped to the
limit the data allows, and its reply is now observed on wire 1731 on **12** connections, the rest blocked on reward
configuration the owner must supply
([`Task14_4_DailyCheckin_Recovery.md`](Task14_4_DailyCheckin_Recovery.md)). 14.4 is now the one priority with a
*before-and-after* measurement rather than a routing claim: the two pre-repair connections retained in the dump
asked the check-in question **22,377** and **21,553** times and were answered on wire 197 each time, and the
connections on the repaired builds each ask **once** and get one `S->C 1731 map=yes` 7–17 ms later
(§7.6 of the stabilization report).

The reason 14.5 does not start has changed shape but not verdict: **Shu (§7) is still not closed**, even though
Task 14.7 removed the blocker this document used to blame for it.
[`Task14_Shu_System_Recovery.md`](Task14_Shu_System_Recovery.md) §16 records what is now true: the collision was
not accepted, worked around or bypassed — `eServer_CHANNEL_INFO_REQ` was re-anchored to the number the client
actually uses for it (`1811`, [Opcodes.cs:436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L436),
manifest identity row `1811→1811`), which frees RX 1979 for the Shu pair without displacing any live mapping, and
the shipped walk now keeps `RX 1979→850` and `TX 850→1979`. The owner's 11-16/11-17 sessions then made that
**runtime-observed on 9 connections in both directions** — the level §7.5 had never reached. What keeps the row
open is everything behind the wire: **inner 22 and 23 cannot be named** from any retained body or CSV row, so they
fall to a `default:` arm that logs and constructs nothing (a repair in the 22:54 build, therefore *not* yet booted);
**37 of 49** captured Shu requests are followed by no S->C frame within a second; and the confirmed database
defects — `buyItem` ignoring `usp_subtractByType`'s insufficient-funds return before `giveItem`, non-branch
`useItem` consumption, unclosed early-exit transactions, invisible `deleteItem` failure — are **P1–P10 of
[`Task14_7_Shu_Database_Proposal.md`](Task14_7_Shu_Database_Proposal.md), all NOT EXECUTED — awaiting Owner
Approval**, because §4 of this task makes a write-scope change an approval item rather than an edit. Criterion 11
("no fake data/success") is therefore still not satisfied globally, and §7.7's own sentence — "Do not close Shu
System merely because its Login List renders" — is the reason re-opening Events on a routed wire would be wrong.

So the ceiling-raising items are, in order: the **`SHU-DB` approval** (P1–P10 with their migration order and
rollback), **`SHU-INNER-22-23`** (one reference-client capture or the client's own enum — not a guess), the owner's
first boot of the **22:54** binaries, and **`CAPTURE-1`** (task #201, bodies survive rotation). These actions can
proceed independently, but clearing any one of them does not open 14.5: all required prerequisites must be resolved
and tested. Task 14 §2's seventeen rules (the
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
which need the read-only DB ask `SHOP-LIMIT-1`, not a capture. **14.7 re-rendered the same instrument over the newer corpus and the picture held while growing: 77 paired request/ACK exchanges, 63 with no failure code, 9 refused with reason 37 and 5 with reason 4** (`D2-outcome`), which is the enforcement path refusing a second and third time on the same sell numbers rather than a one-off. |
| **14.3 — Farm / Public Park** | **A measured refusal, with one demand shipped for a different system.** No farm or park pair was taken: `RX 1192→1122` would evict `RX 1614→1192` (combination-shop item detail) and `RX 1122→455` (competition-event player count), and **both of those translate on 34 of the 44 captured connections today** — 22 of 31 when the lobby census was pinned, 25 of 34 at 14.6 — and it would additionally throw the `OpcodeRxResolver` chain invariant — measured by replaying the shipped walk with the farm pair seeded, not argued. The client's `1222 PARK_ROOM_LIST_REQ` / `1455 MAKE_PARK_ROOM_REQ` have no server-side counterpart and no manifest row at 1455, so there is nothing to demand. What *was* written in this increment is the unrelated per-item-attribute request the same census found dying in the catch-all (`RX 1967→1955`, [:94](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L94)). No handler, table, procedure or `FarmProtocol` sub-command was invented. | **4 + register-derived measurement**, reported as a refusal. **Levels 6–7 not reached and not claimed**: the farm entry flow has never reached stage 2 with this client, and §13's B-2/B-3/B-4 say what would be needed. |
| **14.4 — Daily Check-in** | One row: **`TX 197 → 1731`** ([:156](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L156)) — the attendance answer was leaving on the legacy number 197, which the R187237 client calls `GET_SERVERSETTING_INFO_CHANGED_ACK`, and now leaves on the wire its own CSV names `NEW_ATTENDANCE_GET_USER_INFO_ACK`. Everything else P4 asks about turned out to be **already implemented or blocked by data**: the claim path is reachable (via `PackedAckMap`, not a switch case — an earlier draft of this increment said it was dead, and check C16 now pins the correction), duplicate-claim prevention is the `PRIMARY KEY` + MySQL 1062 path, the claim and its item grants share one transaction with a rollback, and the reset is `DateTime.Today` with no timezone handling anywhere in the handler. **No reward value, group id, schedule date or table was invented**; `§8` of the 14.4 report is **None**. | **4 + 5 (runtime-observed) + compiled-code + register-derived measurement.** The 03:43 binaries were booted after this demand shipped, so the claim is now measured rather than predicted: `S->C 1731 → 197` with `mapping_applied=yes` on **3 connections** (census `A-demand-TX`) and `C-body/daily-checkin-ack` **3 frames of 10 bytes** — 14.6 §1 correction 2 and row F1. What an earlier draft of this document said ("wire 1731 still carries 0 rows") was a lookup done in the wrong register orientation, and the generator now derives its demand rows from `BroadTestMappingSet` itself so it cannot repeat it. **Not 6**: the panel's rendering, the day shown and whether a claim lands are the owner's to observe — and two data gaps (the missing `Logs/script/attendancerenewal` file and a shipped reward schedule that expired 2026-10-31) mean the answer may legitimately be an empty list even once the wire is right; the 10-byte frames are consistent with exactly that. |
| **14.6-A/B — the five live findings, stabilized** | One demanded TX pair (`TX 1408→716`, [:172](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L172)) and a new census instrument, `tools/gen_task14_live_findings_census.js` → `reports/Task14/evidence/Task14_live_findings_census.tsv` (158 rows), which is the first artifact in this campaign to derive its own demand rows from `BroadTestMappingSet` rather than restate them. It re-reads the owner's five findings as six root causes (A1 limit, A2 counter, B1 unequip persistence, B2 reply wire, C1 58018, C2 durability) and, in §1, **falsifies four statements** this campaign had published — the "never rejected a purchase" claim, the "no shop reply is observed" claim (a register-orientation error, now structurally impossible), "14.1 routing repaired end to end" and the 85853/109687 account-vs-character provenance claim. No handler, serializer, procedure, table or reward was changed. | **4 for the B2 repair at the time it shipped, and deliberately not 5 then — but 14.7's sessions answered it:** the pair is compiled and Resolver Verified (`Tx.Resolve(1408)=716` asserted as A12 of the 14.1 suite), the Release build carrying it was the never-booted 22:18:55 one when 14.6 closed, and so rung 5 was withheld from it; the owner has since booted the 15:08:55 build, which carries the same demand, and `S->C 716 → 1408 map=yes` is now observed on **5 connections** with the 6 `1408→1408 map=no` rows left standing as history. The defect it fixes had been CAPTURE-OBSERVED (6 rows / 12 frames on 1408, `map=no`, 0 on 716) in a corpus that predated the repair. A1's enforcement is CONFIRMED, its data gap LIKELY behind `SHOP-LIMIT-1`; A2 is CONFIRMED as a serializer no-op and unfixed pending `SHOP-LIMIT-2`; B1/C2 are CONFIRMED in source with the fix gated on `DB-1`; C1 is CONFIRMED for 58018 and UNKNOWN for the other three items. **Nothing here is 6.** |
| **14.6-C — Shu transformation system** | **SUPERSEDED AS A DECISION PACKET BY 14.7 BELOW — kept because it is the record of what was known before the repair.** **No production change.** The routing diagnosis was revalidated against current source (§7.1's five inherited claims all CONFIRMED, plus one material correction: the manifest already carries both Shu directions at [R187237OpcodeTable.cs:656](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L656) — they are *excluded*, not missing), the §7.5 trace was walked stage by stage, the collision was measured in both directions against the shipped walk, and the mirror showed that renumbering `eServer_CHANNEL_INFO_REQ`'s logical 1979 frees both Shu directions at RX 470→471 / TX 470→471 with **no** demand — with a negative control (815) proving the instrument would have caught a displacement. **Not applied then**: it was a production edit to `Opcodes.cs:436` and the owner's to approve; 14.7 applied a *different* one to the same line, on the client's own 1811 evidence, and the 471/471 route was rejected as privileging a count over a path (§15.1). | **Source Verified + Capture-Observed + Resolver-Verified diagnosis only, at 14.6.** Shu was **NOT closed** then and §7.7's criteria scored 5 UNKNOWN / 4 BLOCKED / **1 FAIL** (three shipped sites answer success without one) / 2 PASS / 1 SOURCE-ONLY / 1 CONFIRMED-as-not-satisfied. 14.7 repairs those three C# sites and re-scores the fourteen criteria in §15.6 — criterion 11 is still **not** satisfied globally, because the DB half is `SHU-DB` and 14.5 Events stays blocked behind it. |
| **14.7 — Shu recovered, not just diagnosed** | **Applied, and it is the reason 14.6-C's "not applied" no longer stands.** Three production changes, each traceable to a measurement rather than a preference: **(i) the collision was removed instead of paid for** — `eServer_CHANNEL_INFO_REQ`'s agent-side logical moved from 1979 to **1811**, the number the client's own CSV assigns it ([csv:1800](file:///D:/TRTH_SERVER_20261028-main/csv/trgame_unpacked_opcode.csv#L1800)), which makes its manifest row *identity* at [R187237OpcodeTable.cs:608](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L608), frees RX key 1979 and lets the existing Shu row at [:656](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L656) keep itself in both directions ([`Opcodes.cs:435-436`](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L435)); **(ii) the proven C# fake-success and fake-selection sites were repaired** — 9 production files, the list of what each one stopped doing is §15.3 of the Shu report; **(iii) an unnamed Shu vector now says so** — a `default:` arm at [`ClientConnection.cs:1051-1053`](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1051) that logs inner / remaining bytes / redacted account and **constructs no reply**. No opcode, inner value, payload layout, reward, stored procedure, table, DB record or authorization entry was added; `ARMED_APPROVED` is still **RX 5 / TX 3 / permitted 8** and the broad demands were still **RX 3 / TX 7** at that increment (14.8-B seeds **4 / 11** now, so the count below is 14.7's, not the current table's). | **4 Release build + 5 runtime-observed for the routing, in both directions.** `C->S 1979→850 map=yes` and `S->C 1979→850 map=yes` on **9 connections** each (2026-11-16T09:47:16Z→19:43:04Z), with the pre-routing `raw 1979 map=no` / `raw 850 map=no` shapes stopping on 2026-11-15, and Channel Info's own ACK still observed post-change (`S->C 693→2055 map=yes`, 3 connections after, 8 corpus-wide) so the re-anchoring is not a transfer of the outage. **Not 6, and two hard ceilings are stated rather than smoothed:** **37 of the 49** retained Shu requests in the corpus have **no S->C frame within 1 s** on that wire, and the two inner numbers the bodies show (**22**, **23**) cannot be named from any CSV, manifest row, legacy handler arm or retained reply (**24 rows / 4 connections** and **13 rows / 3 connections** — the largest and fourth-largest Shu inner demand in the corpus), so they are `SHU-INNER-22-23` and not implemented. The `default:` arm and every data-truth repair live only in the **22:54** binaries, which have **never been booted**, so that half is Source + Offline. The DB half — **P1–P10** — is **NOT EXECUTED** pending `SHU-DB`. |
| **14.8 — the Inventory / Item / Equipment / Avatar checkpoint itself** | Four demanded pairs in one production file, taken the way 14.1/14.2/14.6 took theirs — only where the register shows an answer leaving on a number this client names for another system, and only where the rival it displaces has **0** observations on the side that lets it fire: `RX 1648→351` ([BroadTestMappingSet.cs:116](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L116), the trade request, which 7 connections had dispatched as `STORAGE_GIFT_ITEM_ACK`), `TX 676→1685` ([:213](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L213), the cube-open answer arriving as a reset notice), `TX 221→737` ([:230](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L230), the costume bookmark) and `TX 140→1332` ([:246](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L246), the experience answer). Three gaps were **refused on measurement** and registered instead of invented — warehouse list DW-019, durability `C->S 166` (no manifest row, no enum, no handler) DW-020, `USE_ITEM_EX` / `STORAGE_USER_INFO` (name no opcode, 0 rows ever) DW-021 — trade completion is named DB-gated as DW-022, and **F6 item move/sort/expand closed as measured absence**. The sweep this increment ran also exposed a defect the Owner never reported: `eServer_STAT_SYSTEM_PAY_PAGE_RESULT_ACK` passes through untranslated onto the notice wire, and demanding its own wire 794 costs the **live** `NOTICE_MSG_ACK` route — that is DW-024, Shop's decision at step 4, not a pair shipped here. An instrument hole was repaired on the way: three runners demanded a byte-identical census of a register that is a live corpus, which is impossible while the Owner tests, so `tools/check_census_reproduction.js` now compares them **as claims** — every subject's kind/subject/note exact, integer counts append-only, and a subject measured at zero still zero. | **4 (Release build 2026-11-18 03:29, 0 errors / 123 pre-existing warnings) + Resolver-Verified + compile-proved routing. Level 5 is NOT claimed for these four pairs and level 6 certainly not**: the register's newest frame is 2026-11-17T20:01:45.209Z, the build is 20:29:22Z UTC, so `S->C 1685`, `S->C 737`, `S->C 1332` and inbound logical 351 all measure **0 rows** post-build. The deliverable is §5 of `reports/Development_Priority/Development_Priority_Roadmap.md` — the 10-item Owner Checkpoint — and the system stays open until the Owner answers `PASS` / `BUG` / `WAIT` / `SKIP`. Sweep after the build: 39 PASS / 3 FAIL (the DW-016 historical guards, explained not silenced) / 2 SKIPPED; 14.8's own suite 71 checks. |
| **14.8-B — the Owner's live answer: two BUGs** | The Owner ran §5 and returned **6 `PASS` / 2 `BUG` / 1 `NOT APPLICABLE`**, which is what reopened exactly two of the eleven functions and froze the other six ("รายการ PASS ต้องรักษาพฤติกรรมเดิมไว้ ห้ามแก้โดยไม่จำเป็น"). **BUG-1 cube Store** had two halves, both measured first: the storage list the client polls left on wire 993 `map=no` on **36 rows / 36 of 46 connections** (13,222 dump frames) while its own 2040 had **0 rows** — fixed by the **fifth demand**, `TX 993→2040` ([:277](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L277)), whose displaced rival `TX 200→993` is **live once** (1 `map=yes` row in 7,017) and is therefore disclosed at the checkpoint and pinned by `LoginLobbyActivationRehearsal` A02c3 rather than buried — and the item loss itself: `usp_itemcube_accept` deletes the cube row (starter SQL:38412) and only then `SIGNAL`s `Invalid count` for a stack of anything but one (38419-38423) with the delete's `COMMIT` permanent at 21880 and no transaction of its own, so the handler now refuses that attempt **before** the call and answers the same `DB_ERROR` with the row intact ([CubeHandle.cs:102](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/CubeHandle.cs#L102)); the procedure is **DW-025, proposal NOT executed**. The gift tab's **10,069 `Data is Null`** lines got four `IsDBNull` guards ([ShopHandle.cs:960-963](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L960)). **BUG-2 Equip/Unequip** was two silence sites: `Handle_ItemOnOff` discarded the **first** equip request of every session for 58018 behind a `ChangedTalesBook` flag nothing read (the Owner's burst: 7 `C->S 118` against 6 `usp_item_On` refusals), and a refusal answered **nothing**, so it was indistinguishable from a lost packet — the flag and its branch are gone ([MyRoomHandle.cs:1298](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L1298)) and refusals now answer `!bOnOff` ([:2139](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L2139)), licensed only because every `SIGNAL` in `usp_item_On` (40500/40521/40526 vs transaction 40530 / first write 40532) and `usp_item_Off` (40452/40460/40465 vs only UPDATE 40469) precedes its first write. **No equip rule was invented and no row was claimed fixable**: 58018 has no row in `tblAvatarUser`/`tblAvatarUserCharacter`, so C1/DW-012 and DB-1/DW-007 stay open, the in-room refusal half stays silent as **DW-026** (0 corpus rows show this client taking an `ITEM_ONOFF_ACK` in a Room), and PART 2 corrected the record: **this product has no player-to-player trade at all**, only Random Trade with the Server, so `DW-022` moved `BLOCKED` → `DEFERRED` as Database-related work and nothing was built for a second player. Five files, **92 insertions / 20 deletions**; §6–§7 of the priority roadmap carry the round and its ten-item checkpoint, and the §5 refusal of `TX 993→2040` is kept as written with the reversal recorded beside it. | **4 (Release build 2026-11-18 **06:47**, 0 `: error` / 123 pre-existing warnings) + Resolver-Verified + Offline-Automated + 5 (Server Startup), and the startup frames are the Owner's, taken twice.** The claim this row made an hour ago — "Not 5 … these binaries have never run" — was overtaken by the Owner's own sessions: the register now holds **7,205 rows / 47 connections**, newest **2026-11-18T00:04:17.049Z**, and 188 of those rows postdate the 06:47 build (conn `676cbb79-000001`, 07:01:44→07:04:17): `S->C 2040 → 993 map=yes` on **6** frames answering **6** `C->S 869 → 988` requests, `raw 993 map=no` **0** frames after the build against 13,222 before, `S->C 716 → 1408 map=yes` **16,301** times with **0** unanswered, plus `C->S 118 → 1956`, `TX 737 → 221` and `TX 1332 → 140`. The earlier 03:29 build was booted too (conn `34e75466-000001`, 199 rows, 04:20:56→04:26:58) and shows the cube chain live — `C->S 271 → 890`, `S->C 1815 → 522`, `TX 676 → 1685` — and, in the same boot, `S->C raw 993 map=no`, which is BUG-1's routing half reproduced on a shipped binary. `TX 676 → 1685` and `RX 1648 → 351` have **0** rows on the 06:47 build because no cube was opened and no trade request was sent there. **Not 6**: no store on this binary, no in-room equip, and none of the six `PASS` screens re-checked — the Owner's observations alone, and the loop that answering the equip refusal costs is **DW-027**, an Owner decision rather than a fix. 14.8's suite **98 checks** (new sections G ×9 and H ×10), sweep **39 PASS / 3 FAIL / 2 SKIPPED** over 44 verdicts in the one serial instance finished **2026-11-18 08:08 Thailand** (two overlapped instances earlier tonight shared `${TEMP}/task14_1_final_sweep.log` and `${TEMP}/tx_collision_proof.exe` and produced a 69-line transcript with `run_tx_collision_proof.sh` red at exit 127 — the instrument, not the code; green when run alone), gate probe over the built `exe`: `RX 5 / TX 3` approvals intact, broad 470/471 with 164/162 excluded, **demands resolving as shipped RX 4/4 / TX 11/11**, `approved … displaced = 0`, **0 identity violations** across 754 enum values. The Owner's test instructions and the exact binary are roadmap **§7** items 9 and 10. |
| Task 14 evidence artifacts | `reports/Task14/evidence/Task14_1_inventory_stored_procedures.sql` — the four inventory procedures verbatim from the owner's schema dump, via `tools/gen_task14_1_proc_evidence.js`; `Task14_2_shop_wire_census.tsv` — 46 register-derived rows from the frozen 4,031-row / 29-connection corpus, via `tools/gen_task14_2_shop_census.js`; **the same generator's second output** `Task14_2_shop_wire_census_post_activation.tsv` over the **4,226-row / 31-connection** register as it stood when it was rendered (sha256 `8d55d572aca4…`), which is what §14 of the 14.2 report reads — the register has since grown to **4,804 / 34**, and §7 says plainly what that costs; `Task14_3_4_lobby_systems_census.tsv` — 42 subjects covering item attributes, the check-in round trip and all eleven farm pairs, via `tools/gen_task14_3_4_census.js`; and the new `Task14_live_findings_census.tsv` — 158 rows in 12 kinds (`A-*` demands, `C-body` decoded payloads, `D*` shop outcomes, `F-*` the whole Shu surface, `G-*` the limit-scope reads) over the **4,804-row / 106,196-frame** corpus, via `tools/gen_task14_live_findings_census.js`. **14.7 re-rendered that same generator over the current 6,617-row / 44-connection / 25,402-frame corpus into a new file** — [`Task14_live_findings_census_post_task14_7.tsv`](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_live_findings_census_post_task14_7.tsv), 223 lines — and left the committed 158-row census in place as the 14.6 diagnosis, because the F-* rows are the ones that carry the routing claim and a re-render over them would have destroyed the before-picture. Its header pins the register's sha256, row count, render timestamp and generator, names the six dump files it read and re-quotes the walked populations (RX/TX kept 470/470, excluded 164/163, manifest 735, demanded RX 3 / TX 7); the per-row columns carry each subject's own span. | Reproducible from the dump / register; read-only, no account identifier. The `.sql` is **procedure definitions only, no table data and no credentials** (11 781 bytes; its header pins the dump's sha256 and the line each procedure was read from) — that is why it is committed while `database/` stays excluded by [.gitignore:64](file:///D:/TRTH_SERVER_20261028-main/.gitignore#L64) for being a 104 MB install input *with table data*, and why `tools/run_task14_1_acceptance.sh` can still read it: the file is the input to 14.1's stored-procedure checks, so leaving it out would ship a suite that is red on a fresh clone. Nothing from it was ever executed. `F-*` rows are cited by `kind / subject`, not by line, because a re-render moves the lines. |
| Task 14 acceptance suites | `tools/tests/Task14InventoryRoutingAcceptance.cs` + `tools/run_task14_1_acceptance.sh` (**72 checks** — A12/A13/A14 were added for the new TX demand and the reply-wire defect), the shop suite + `tools/run_task14_2_acceptance.sh` (**117 checks**, A 23 / B 16 / C 10 / D 14 / E 27 / F 11 / G 16) and `tools/tests/Task14LobbySystemsAcceptance.cs` + `tools/run_task14_3_4_acceptance.sh` (**105 checks**, A 16 / B 14 / C 24 / D 22 / E 21 / F 8) — sections A–F judging the shipped resolvers, profile factory and broad walk as the live connection would, and reading the login-only code (dispatch, `ItemHandle`, `ShopHandle`, `AttendanceHandle`, `PackedAckMap`, the shims, the serializers, `PacketWriter`) and the stored-procedure text as **text**, so a rename or a widened field turns a line red. **Section G is a different kind of section**: it re-runs the same generator over a newer register and refuses to let the demands be described as untested now that they are observed. All three runners supply the authorization flags the C# controls need. **Three existing assertions moved and three were added, all of them counts of demands or rivals — none was narrowed** (each is named with its line in 14.6 §7.2). **14.7 added a fourth suite and, after one cycle of disclosure, a runner for it**: [`tools/run_task14_7_acceptance.js`](file:///D:/TRTH_SERVER_20261028-main/tools/run_task14_7_acceptance.js) compiles the resolver sources in scratch copies for all five collision choices (**30 checks × 5**), extracts the shipped Shu switch and runs it against the production `PacketReader` (**29** + a control that exits 5 when the `default:` arm is deleted), compiles the production serializers and cache against narrow scratch-only stand-ins (**23**), scans the sources for fabrication (**37**) and re-derives the census's own claims from the register and the walk (**13**, with a second control that fails when `answers on raw 850` is re-hardcoded) — and [`tools/run_task14_7_acceptance.sh`](file:///D:/TRTH_SERVER_20261028-main/tools/run_task14_7_acceptance.sh) puts it inside the sweep glob, which is the hole §15.5 of the Shu report had to disclose in prose before the runner existed. | **All four compiled-source suites PASS**, but in two different ways, and the difference is the point: `run_task14_1_acceptance.sh` and `run_task14_7_acceptance.sh` are green **end to end** (72 checks; and the Shu suite's 252 stage checks), while the shop and lobby runners are red at their **step 0** corpus guard and green at step 1 when run directly (117 and 105 checks, exit 0). §7.3 states why the two artifacts were left unpinned instead of refreshed to buy a green; 14.6 §7.1 quotes the five reds that sweep had *at that time*, and §16.6 of the Shu report quotes the three it has now, verbatim, with the reason each refuses. |
| Two preserved guards repaired, not relaxed | increment-8 **T12** (evidence-widening) now names *both* shipped mapping sources and derives them from source, pinned to the compiled table's populations — **470/470/165/164** when 14.7 shipped it, **470/471/164/162** as 14.8's four demands moved it; when 14.8's sweep turned a third red that no attribution covered (a `S->C` logical the shipped table could not translate at all), the case gained a **fourth** category — unmappable pass-through, with `TX 256` as the subject and `TX 1035→256` as its negative control — rather than a relaxed expectation, and the defect it exposed is registered as DW-024 instead of fixed here; increment-8 **T15** (capture bound) now states Task 14 §3's actual bounded claim by key **value**. | Green (16/16), each new branch proven able to fail in a temp mirror. |
| Three instrument holes closed | the scratch-dryrun runners delete their temp `exe` before compiling; increment-8 case 15 and increment-7 case 9 read `settings.ini` keys by name/value instead of by substring; `tools/explain_broad_mapping_walk.js` became the single require-able replay of the shipped walk so nothing re-implements the chain guard. | Green, plus the substring hole's cause is recorded (a comment at [bin/settings.ini:32](file:///D:/TRTH_SERVER_20261028-main/bin/settings.ini#L32)). |
| Stale mutation controls re-pointed | 5 controls of `tools/run_increment24_mutation_controls.sh` (C06/E02/E03/E04/E06) compared the **Increment 24** dry-run markdown, but the suite's `COMMITTED` pointer moved to the Increment 25 artifact in the previous increment, so the controls had drifted, not the checks. They now live only in `tools/run_increment25_mutation_controls.sh`, where all five bite. | `run_increment24_mutation_controls.sh` **23/23 ok**; `run_increment25_mutation_controls.sh` green. |
| The sweep itself preserved as a runner | `tools/run_task14_1_sweep.sh` executes every `tools/run_*.sh` in the repo, writes `RESULT <verdict> <path>` per runner plus the full transcript to `${TEMP}/task14_1_final_sweep.log`, and skips only itself (recursion) and the owner-excluded runner (SKIPPED). §7's table is its output, not a hand-tally. | Green; re-runnable by the owner. |

## 3. In progress

- **14.3 Farm / Public Park is closed as a refusal, and what is in progress is the decision it hands back.**
  The full trace, the eleven-pair census and the measured cost are in `Task14_3_Farm_Recovery.md`; the short
  version is that the farm request's own number is claimed twice over in the manifest the shipped walk keeps —
  `RX 1614→1192` (combination-shop item detail) and `RX 1122→455` (competition-event player count) — and both
  of those are **translating today**: 22 of the 31 connections when the lobby census was pinned, 25 of 34 after
  the 14.6 sessions, and re-measured against the current register as **34 rows / 34 connections each**, while the
  farm request itself arrives on raw 1192 `map=no` on **34 rows / 34 connections**. So seeding `1192→1122` as a demand evicts two working systems and
  additionally throws the `OpcodeRxResolver` chain invariant. That was replayed against the shipped walk, not
  argued — and the lobby suite's own step 0b still re-runs that replay on every sweep, reporting
  `kept=470->469` and `cost: 2 manifest row(s)`, which is what keeps the refusal tied to a measurement rather
  than to prose. Task 14.7's Shu change does not soften it: it moved keys 1979 and 1811, neither of which is
  1192, 1614 or 1122, so the farm still has no route and none was written. What remains open is not a Qoder task: it is blocker **B-1** (the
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
  here**. The wire now agrees: the check-in answer leaves on the wire its own CSV names for
  it — `S->C 1731 → 197 map=yes` on **12** connections — with **8 retained bodies of exactly 10 bytes** (census
  `C-body / daily-checkin-ack`), the empty-list shape the missing schedule predicts. So this bullet cannot be
  closed by a capture alone, and more traffic on a correctly addressed empty answer is not a fix.
- **Shu — the routing question is closed and what is open is function, in three named places.** §13's A/B/C
  decision is **superseded, not chosen**: 14.7 applied the fourth thing the evidence supported — re-anchoring
  Channel Info to its own client number (§2's row above and §15.1 of
  [`Task14_Shu_System_Recovery.md`](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/Task14_Shu_System_Recovery.md)) —
  and the pair is now runtime-observed on **9 connections in both directions**, so "in progress" no longer means
  *waiting for a mapping decision*. Three things remain, and none of them is a mapping: **(a)** the **22:54**
  binaries — the only ones carrying the `default:` arm and the nine data-truth repairs — have **never been
  booted**, so that half is Source + Offline until the owner runs it; **(b)** Shu inner **22** and **23**, the
  largest (24 rows) and fourth-largest (13 rows) retained Shu inner demands, cannot be named from any CSV,
  manifest row, legacy handler arm or reply, which is why **37 of the 49** retained Shu requests get no S->C frame
  within 1 s and why this is `SHU-INNER-22-23` rather than an implementation; **(c)** **P1–P10** of the DB proposal
  are **NOT EXECUTED**, so criterion 11 ("no fake data/success") is not satisfied globally until at least P1 lands
  on staging — and until it does, the mutation scenarios cannot be judged from a screenshot.
- **The 22:54 binaries have never been booted.** This is the clause this document used to attach to the 03:43
  build, then to the 22:18 one, and both of those questions have since been answered by traffic: the 22:18 build's
  only new demand, `TX 1408→716`, is now observed `S->C 716 → 1408 map=yes` on **5** connections, and the 6 rows /
  12 frames on raw 1408 `map=no` that measured the defect are history rather than the current shape. What is
  genuinely unobserved is everything the **22:54** build adds over the 15:08 one the owner last ran: the
  `default:` arm for unnameable inners, the name/status/MP hydration repairs and the removal of the list-triggered
  UPDATEs. The next authorized boot answers them the way section G answered 14.1 and 14.2 — an unhandled inner
  should start appearing in the Agent log as a named line instead of vanishing, and the Shu list should stop
  writing the database on its way to the wire.
- **14.2 steps 7–11 and 13 — closed as far as the wire goes, now gated on live data.** The owner's later
  sessions plus `ProtocolCaptureFullBody=true` produced **55 decoded purchase bodies** at 14.6 and **77 paired
  request/ACK exchanges** now, and reading them gives the same shape at both census
  renders: refusals *are* reaching the wire (9 carrying reason 37 and 5 carrying reason 4 across 43 distinct sell
  numbers), and the concentration is the finding: four sell numbers absorb 5–13 purchases each — `25047` takes
  **13 and is never refused**, while `42519`, `40647` and `40666` each take 5–6 and are refused exactly once —
  and `40644` is refused on **both** of its attempts, after its first. That promotes the enforcement question from "never
  reached" to **CONFIRMED working**, and turns the owner's complaint ("purchases past the monthly limit") into a
  specific data hypothesis: **a missing `EssenShopBuyLimitCount` row for the sell numbers actually on sale**,
  testable only by the read-only query `SHOP-LIMIT-1`. The currency deduction and the procedure `ret` codes are
  still not observable from packets. Task 14 (2026-11-14) §2 Priority 2's warning (`:174`, "Do not assume the
  purchase problem is caused by opcodes alone") — carried forward as 2026-11-15 §3.1's "Do not fix only the UI
  counter" (`:143`) — is
  now demonstrated rather than anticipated: routing was fixed first and the limit still misbehaves.
- **P5 live session (inherited Task 13 item, task #182).** The owner has kept running: the register now carries
  **44 connections**, and the sessions since this bullet last read "three" are the ones on the 11-16/11-17 builds
  that produced every runtime-observed claim in §2. What remains behind it is still the *reporting* half, and 14.7
  sharpened it rather than shrinking it: nobody but the owner can say whether the Shu list rendered with real
  names and real statuses, whether the bag, the shop panel or the check-in panel showed anything, and whether an
  unequipped item now stays off. The written §12 procedures — bag rendering (14.1), the six-step shop check
  (14.2), the check-in walk (14.4), the unequip/relog check that separates B1 from B2 (`LIVE-1`), the Lobby walk
  and now the Shu walk in §15.6 of the recovery report (Login/Lobby and Channel Info on 1811 **first**, then Shu
  list/status and inner 15 with the reply on **1979**, not 850) — are still the queue, now with one boot of the
  **22:54** binaries in front of them.

## 4. Not started

**14.5 Events** has had no reading at all — not a census, not a handler trace, nothing — and the task's own
header line is why: "BLOCK Task 14.5 — Events until Task 14 prerequisites are genuinely satisfied", restated in
§1 ("Do not start Task 14.5 Events") and again in §15. As of Task 14.7 the gate has **moved shape rather than
opened**: §7's Shu system got its recovery implementation, its routing is runtime-observed on 9 connections in
both directions, and the fourteen criteria were re-scored in §15.6 — where **criteria 1–11 all still carry a**
`LIVE UNKNOWN`, `SOURCE-ONLY` **or** `NOT SATISFIED` **verdict** and criterion 11 ("no fake data / success") is confirmed **not satisfied globally**
because the database half is `SHU-DB` and P1–P10 were not executed. So Events is blocked by *unverified function
and an unapproved DB proposal* now, where before 14.7 it was blocked by an unrouted transport. Writing the events
census first would still be trading a hard blocker for a soft one. What the next reader should know is that **this task contains no Events specification** — those
three lines are the complete set of Events references in it, so 14.5 arrives with no acceptance criteria of its
own and has to be worked in the shapes §10 and §12 do define: §10's shared-state list (Login / Inventory /
Equipment / Wardrobe / Shu / Private Room / Gameplay / Save-Load / Packet Serialization / Session State) with
"Determine whether the reported problems share a root cause" and "Do not fix one system by breaking another",
read through §12's phase sequence A–F. Its starting method is the one 14.2, 14.3/14.4 and 14.7 used — enumerate the
manifest rows named for the system, measure both sides of each against the register, and only then decide
whether a number is a defect or simply unexercised — because 14.3 is precisely the increment where that method
*refused* a change the earlier reading had planned to make, and 14.7 is the increment where the same method
declined the 471/471 mapping count in favour of the path the client actually uses.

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
| `LIVE-1` | A live Client session driven by the owner (Qoder does not automate the client or touch credentials). | Owner | The owner has since booted the **2026-11-16 15:08:55** binaries and left 44 connections of register behind them, and that closed the last wire-level question this row carried: `RX 1967→1955`, `TX 197→1731` (now **12** connections) and — the one this row said had "never been in front of a client" — **`TX 1408→716` on 5 connections** are all runtime-observed, as is the Shu pair on **9**, the check-in retry storm is measurably gone, `ATT-1`'s fail-closed refusal is in an Error log, and shop refusals reach the wire with reason codes. **What still needs a session is level 6 — what the client rendered** — plus the first boot of the **22:54** binaries, which carry the `default:`-arm repair and every data-truth change and therefore have never been in front of anything. Hypotheses H2 (single-page bag reply) and H3 (the paged reply echoes the broadened `position`) stay undecided; no P3 verification either. |
| `BODY-1` | **Closed for the request half, reopened on the reply half.** This row used to say the *purchase request* layout was UNKNOWN because a 71-byte frame never divided into the parser's `8 + 56n`. The deployed capture now retains that body, and it decodes against the handler's own offsets (`ShopHandle.cs:30-39`) — all **77** retained requests, `sellItemNum` at record offset 52 (§3 of the stabilization report). What is genuinely un-published is the **record layout the R187237 client expects on wire 1681** (the buy-count reply): the CSV says `b4`, which names a field type, not a record. | A client-side capture of wire 1681 (ask `SHOP-LIMIT-2`) | Inventing a layout is what Task 14 §2 forbids, so `GetShopUserBuyList_ACK` stays a documented no-op and P2's "limit shown correctly" half is unmeasurable. The purchase path itself is no longer blocked by this row. |
| `CAPTURE-1` | Bodies do not survive a session. Measured on the five current-schema rotations: **106,196 frames / 43,029,442 bytes / 405.2 B per frame**, covering only six connections, because two ~7-minute logins ate 84.2 % of them — `89811caa-000001` 45,005 frames in 6 min 53 s and `190e7c4a-000002` 44,400 in 6 min 11 s. **87,863 of those frames (82.7 %, 25,084,942 bytes = 58.3 %) are the two attendance numbers alone**, i.e. ~110 frames/s and ~2.7 MB/min from one client asking one question, so an 8 MiB rotation fills in about three minutes and `ProtocolDumpKeepRotations=4` forgets everything else. **Re-measured on the five rotations retained today: 25,402 frames / 12,227,302 bytes / 481.4 B per frame covering only 10 of the 44 register connections**, and the concentration is the same shape as before — `adc5a5ca-000003` (8,511) and `-000004` (8,448) are 66.8 % of it, so 34 connections have already been forgotten. | Qoder, as its own increment (task #201) | The 16:14–19:55 frames — including every purchase attempt before the 11-15 sessions — are unrecoverable. Needs a per-(direction, opcode) row budget, keeps schema v4 and fail-closed redaction, and needs its own acceptance suite. **Its severity just dropped by itself:** the hammering was the check-in defect, and the repair that stopped it (§1, `LIVE-1`) is in every build from 03:43 onward — the three post-repair connections contributed 3 + 3 = 6 attendance frames between them. A future session now retains what it did without new tooling; the budget is still worth building for the sessions that ask a lot legitimately. |
| `ATOM-1` | No atomicity across the items of one purchase: the handler loops the list and opens its own `MySqlConnection` per item ([ShopHandle.cs:93-95](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L93), [:425-436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L425)), no `MySqlTransaction`. | Owner ruling (a transaction wrapper is a reviewed change) | The P2 requirement *"no duplicate purchases or currency deductions"* cannot be answered from source alone; the only guards present are inside the procedures plus the `Duplicate entry` reconciliation at [:466-479](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L466). |
| `REDACT-1` | Account identifiers reach the log unmasked: `grep -rn 'Log\.' AgentServer --include=*.cs \| grep UserID` = **51 lines in 18 files**, 7 already through `CaptureRedactionPolicy.RedactAccount`, **44 not**, 3 of them in the shared catch-all at [LobbyUnhandledHandle.cs:205](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/LobbyUnhandledHandle.cs#L205). | Owner ruling | Recorded, not edited: rerouting a line every system shares is a redaction change, not a shop fix, and belongs to neither 14.2 nor 14.3. |
| `ENTRY-1` | `ENTRY_SYSTEM_SHOP_SCHEDULE_REQ` (C->S 1117, asked by **34** connections, still `mapping_applied=no`) has **no implementation** — only a stub serializer that emits `openFlag = 1` and an end stamp 50 years out. | Owner decision | Deliberately **not demanded**: answering "is the shop scheduled to open" with "open, never closes" is a fake success response, which §2 rule 9 forbids. Recorded as NOT IMPLEMENTED (stub only). |
| `428-1` | C->S 428 is sent by **34** connections in the current register, the client CSV names no packet at 428, and the manifest has no row whose raw value is 428. | Owner's live session | It is the *logical* of the couple ACK the RX 1789 demand displaced. Recorded, not mapped — naming an unnamed request is what §2 rule 3 forbids, and what the 2026-11-14 document's §1 `:36` forbids in the same words. |
| `FARM-1` | Wire **1192 is claimed by two systems at once**: the client's farm request arrives on it untranslated (**34 rows / 34 connections** of `C->S raw 1192 map=no`), while `RX 1614→1192` (combination-shop item detail) and `RX 1122→455` (competition-event player count) are the kept pairs that *use* those numbers and translate on **34 of the 44** connections today (`C->S raw 1614 map=yes` 34/34 and `raw 1122 map=yes` 34/34). Taking the farm pair evicts both and throws the resolver's chain invariant — measured by replaying the shipped walk, not predicted. | Owner ruling (14.3 B-1) | No farm mapping exists and none was written. The three ways out are the owner's choice: accept a broken shop/competition path, produce capture evidence that the client sends those two on other wires, or capture the farm panel with the shop disabled. |
| `PARK-1` | The client's park numbers `1222 eServer_PARK_ROOM_LIST_REQ` and `1455 eServer_MAKE_PARK_ROOM_REQ` have **no server-side counterpart**: no `Opcodes` member and no manifest row carries 1455 in either position, and 1222's outbound projection belongs to an unrelated wedding system. | A mapping *source*, not a mapping decision (14.3 B-3) | Park cannot be routed at all. Writing a server enum for a number the Agent has never defined is forbidden by §2 rule 3 — and, for the 14.3 report that recorded the refusal, by the 2026-11-14 document's §1 `:36` — so this waits for a newer reference build or the owner's confirmation that the park rides the farm packet. |
| `ATT-1` | `AttendanceHandle.cs:83-89` reads the daily reward schedule from `bin/Logs/script/attendancerenewal/essennewattendancereward.txt`, and **that file does not exist in this deployment** — nor does any producer of it: nothing under `AgentServer/` writes to `Logs/script/attendancerenewal`. | Owner data (14.4 C-1) | The handler logs `NewAttendance schedule missing: {Path}` and refuses the claim. The panel can show state but nothing can be claimed until the owner supplies the file; its line format is quoted from the parser in the 14.4 report, and **no group id was invented to create one**. |
| `ATT-2` | The shipped starter configuration's own schedule (`database/…starter….sql`, read as text, executed never) spans **2026-03-01 … 2026-10-31** with the first ten days zeroed, so for today's date `int.TryParse` yields no group id and `groupId <= 0) return false`. | Owner data (14.4 C-2) | Even with a correctly addressed reply, R187237 has no reward to be given for the current date. Both governing documents forbid inventing one, in different words: the 2026-11-15 §9 Track F (`:467`) "Do not create reward schedules or invent Reward IDs" with §2 rule 10, and the 2026-11-14 §2 Priority 4 (`:247`) "Do not guess the newer reward schedule or invent reward values" followed by its own fallback (`:265`) — "If newer reward definitions are unavailable, implement only the verified compatible system and document the missing configuration rather than inventing rewards". Nothing was invented, so the configuration is documented as missing, which is exactly what that sentence asks for. |
| `SHU-1` | **RESOLVED IN TASK 14.7 — by removing the collision, not by paying for it.** The row used to read "the Shu transport opcode cannot be routed without displacing a live pair": `C->S raw 1979` arrived on 3 connections and `S->C raw 850` left on 30, both `mapping_applied=no`, because `eServer_CHANNEL_INFO_REQ` was logical **1979** in the agent enum and owned the key both Shu directions need. §13's three costed options are superseded: what shipped is neither **A** (demand, evict) nor **B** (renumber to a *made-up* 1961) but a third thing the evidence supported — re-anchoring Channel Info to **the number the client itself uses for it**, `1811` ([Opcodes.cs:436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L436), manifest row `1811→1811` at [R187237OpcodeTable.cs:608](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L608)). That row is identity, the walk skips identity rows, so RX 1979 is simply free and `Entry("eServer_SHU_PROTOCOL", 1979, 850)` keeps itself in both directions. | Closed for routing; the two rows below carry what remains | Measured, not asserted: `RX 1979→850` and `TX 850→1979` are both in the shipped kept map; kept stays **470/470** while excluded falls 165→**164** / 164→**163** and nonIdentity 634→**633** — one row moved from *translated* to *native*, which is the whole cost. Nothing was displaced, so §7.5's "never bypass a collision" was honoured by making the collision false instead of accepting it. **Runtime-observed on 9 connections in both directions** (`C->S 1979→850 map=yes` and `S->C 1979→850 map=yes`, 2026-11-16T09:47:16Z→19:43:04Z), with the pre-routing shapes stopping on 2026-11-15. Channel Info's own reply is still observed post-change on **3** of those connections (`S->C 693→2055 map=yes`, 8 connections corpus-wide), so the re-anchoring is not a transfer of the outage. **What this row never claimed to fix: routing is not function.** |
| `SHU-INNER-22-23` | Two Shu inner protocol numbers — **22** and **23** — appear in retained request bodies and cannot be named: no CSV row, no manifest descriptor, no legacy handler arm and no retained *reply* identifies them, and their low bytes are not reusable evidence because **271** and **65551** alias inner **15** the same way. | Owner: one reference-client capture of the two panels, or the client's own inner enum | Not guessed. The silent fall-through was repaired instead: [ClientConnection.cs:1051-1053](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1051) gained a `default:` arm that logs inner, remaining bytes, redacted account and buffer length and **constructs no reply** — so an unnamed vector is now visible in the log instead of looking like a handled one. The arm ships in the **22:54** binaries, which have never been booted, so this half is Source + Offline only; a scratch mutation control that deletes the arm fails the suite (exit 5). |
| `SHU-DB` | The Shu gameplay paths' database half: **P1–P10** of [`Task14_7_Shu_Database_Proposal.md`](Task14_7_Shu_Database_Proposal.md), headed by `buyItem` calling `giveItem` without reading `usp_subtractByType`'s insufficient-funds return, non-branch `useItem` consumption, transactions left open on early exits and `deleteItem` failure invisible to the caller. | **Owner approval** of the proposal (staged execution + rollback), then a staging run | All ten are **NOT EXECUTED**. Task 14 §4 makes this an approval item, not an edit: the increment opened no DB connection, ran no procedure, changed no schema or data, and read the starter SQL as text only. Criterion 11 ("no fake data/success") is therefore still not satisfied globally, and until P1 at least lands on staging the mutation scenarios (purchase, hatch, manager, gift) cannot be judged from a client screenshot. |
| `SHOP-LIMIT-1` | A1's remaining half is live data. The starter dump's `essenshopitemselllist` runs 22–17103, and the re-measured census comparison finds **5 of 43** live sell numbers present in that starter data and **38 absent** (`absentSample=42078,25047,40666,…`). The starter *does* carry limit configuration — `essenshopbuylimitcount` has 31,322 rows, 9,463 of the sell list's 11,873 display numbers have a limit row, and 24,021 rows set `fdMonthPurchasingLimit>0` — but that is starter text, not the deployed table. | Owner: one read-only `SELECT` (tables/columns named from the starter `CREATE TABLE` text, not guessed) | Task 14.2 "purchase limit" stays LIKELY rather than CONFIRMED. Enforcement itself is re-measured on 77 paired request/ACK exchanges: **63 carry no failure code, 9 answer `eShopFailed_REASON_NO_RENWAL_SHOP_ITEM_INVALID_COUNT(37)` and 5 `ALREADY_HAVE_ITEM(4)`** — reason codes reaching the wire, which is what proves the guard runs. "No failure code" is not "the item landed": that half is `SHU-DB`/`ATOM-1`. |
| `SHOP-LIMIT-2` | The buy-count reply on wire **1681** has no published record layout: the CSV says `b4`, which names a field type, not the record. **Evidence half corrected by measurement:** this row used to add "and no retained frame carries one", and the current corpus carries **78** of them on **34 connections** — `S->C raw 1681 → logical 880 map=yes`, `pkt_len=18`, every body 16 zero bytes after the 2-byte opcode, i.e. **one distinct payload shape out of 78**. | Owner: one capture from a working client, or the client's struct | A2 ([GetShopUserBuyList_ACK.cs:12-19](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/GetShopUserBuyList_ACK.cs#L12) — `_ = UserBuyCountList; _ = ShopPurchasingLimit; _ = last;` then four literal `ns.Write(0)`, which is exactly the 16 zero bytes the corpus measures on 34 connections) is a **runtime-observed fake answer** with **no** code change, because writing a real serializer here would mean inventing a layout that only a working client can publish. |
| `DB-1` | Two halves, both owner-only. (a) Reading anything about `usp_getCharacterAvatarItem` beyond its stored text requires executing it. (b) The repair B1/C2 need is a **write-scope** change: `usp_item_Off` / `usp_item_On` / `usp_alchemist_repairItem` write `tblAvatarUser` only (SQL:40469, SQL:40532-40543, SQL:15172) while the list reads the union of both ownership tables (SQL:30758-30820) and the guard accepts either (SQL:37102-37103). | Owner | (a) Row counts and the `fdUsing` filter's real effect are quoted from the procedure body, not measured. (b) Task 14 §2's **Database Safety** subsection is what turns this into an ask rather than an edit — "prepare an evidence-backed migration and rollback proposal, then wait for explicit owner approval" — and §8 item 11 is that proposal's scope. No DDL, no data change, no procedure execution has happened, and the rollback-bearing SQL is deliberately **not drafted** until the owner rules which ownership table is authoritative: drafting it against the wrong one is the guess §2's "Never guess table or column names" forbids. |
| `T13-22` | `tools/run_increment22_mutation_controls.sh` is **not run at the owner's instruction**. Its A2/A3/X9 controls still mutate text that no longer exists in the shipped tree (`grep -c` over `git show HEAD:` of the three targets returns 0 for each), so it cannot go green as written. | Owner ruling | Reported as SKIPPED, never as passing. Either the exclusion is lifted so the three controls can be re-pointed and verified, or the runner is retired in favour of the Increment 25 equivalent that already covers the same rules. |
| `INI-1` | `bin/settings.ini` is gitignored, so every deployment switch (both translation gates, the broad-table switch, the capture keys) lives outside version control and is not restored by a checkout. | Owner | A machine rebuild silently returns to compiled defaults — and the compiled default of `EnableBroadSystemMappings` is **false**, so every 14.1/14.2 repair is off until the ini says otherwise. Already recorded as a durability gap in the Task 13 log. |

## 6. Build status

Four Release builds are in play, and keeping them apart matters because each is the highest version some
evidence can honestly be attributed to.

**Current (Task 14.8-B):** `MSBuild.exe TR_SERVER.sln -t:Rebuild -p:Configuration=Release` → **exit 0**, 0 errors,
123 legacy warnings, **2026-11-18 06:47** Thailand (transcript `%TEMP%/build_148b.log`, 30 674 bytes; counted from
the transcript itself: 123 `: warning` lines, 0 `: error` lines), `bin/AgentServer.exe` **1,681,408 bytes** at
06:47:11 and `bin/RoomServer.exe` **764,928** at 06:47:14. `bin/settings.ini` is not a build output and is untouched
(2 654 bytes, 2026-11-14 22:26:56, md5 `be50525094aa0923ebce33d1772905e8` before and after). **Never booted** —
`tasklist` shows no `AgentServer.exe` / `RoomServer.exe` process. What this build adds over the 03:29 one is the
fifth demand and the four source repairs, and it reads back as **demands resolving as shipped RX 4/4 / TX 11/11**:
`Tx.Resolve(993)=2040` joins `Rx.Resolve(1648)=351`, `Tx.Resolve(676)=1685`, `Tx.Resolve(221)=737`,
`Tx.Resolve(140)=1332`, with `Tx.Resolve(256)=256` and `Tx.Resolve(1035)=256` left as DW-024 describes them.

**Previous (Task 14.8):** the same command at **2026-11-18 03:29** Thailand (`%TEMP%/build_148.log`, 30 687 bytes,
0 errors / 123 warnings, `bin/AgentServer.exe` 1,680,896 bytes at 03:29:09), which carried the four 14.8 demands and
none of the bug-round source. **This one was booted** — by the Owner, from 04:19:52 Thailand
(`Error/20261118_041952_Agent.log`), connection `34e75466-000001`, 199 register rows between 21:20:50.197Z and
21:31:32.732Z UTC — and it is therefore the only build in this campaign whose new routes carry Level 5 evidence:
`S->C 676→1685`, `737→221` and `1332→140` each `map=yes` once, `S->C 1408→716` `map=yes` on 6 connections, and the
cube-store chain `C->S 271→890` / `S->C 1815→522` `map=yes` 4/4 with every answer result `0` and the storage list
growing one row each time. The attribution is the demands themselves: an earlier binary cannot fire a pair the 03:29
walk was the first to contain.

**Previous (Task 14.7):** the same command at **2026-11-17 22:54:26** Thailand (transcript
`%TEMP%/release_rebuild_147b.log`), `bin/AgentServer.exe` **1,680,896 bytes**, all six service executables rebuilt.
**Never booted.** Everything that build adds over the booted one — the `default:` arm for unnameable Shu inners and
every data-truth repair — is still in the current binary, and is therefore Source/Offline evidence only.

**Booted:** the **2026-11-16 15:08:55** rebuild (exit 0 / 0 errors / 123 warnings, transcript
`%TEMP%/release_rebuild_147.log`, `bin/AgentServer.exe` 1,680,384 bytes at 15:08:52) is the binary set the
owner's 11-16 and 11-17 sessions ran, so it is the newest build any runtime fact in this document can be
attributed to. **2026-11-15 22:18:55** (exit 0, AgentServer 1,684,992 bytes, transcript
`%TEMP%/build_task14_6.log`) and **2026-11-15 03:43** (`%TEMP%/task14_3_4_rebuild.log`, 30,674 bytes) are the
earlier sets; the 03:43 build was booted twice (`20261115_083013`, 2 connections; `20261115_122736`, 1) and its
demand list had **9 rows**, the 22:18 list **10** (`RX 3 / TX 7`, the difference being `TX 1408 → 716`).

Nothing below is an observation of the 22:54 binaries running; it is compiled state, read back out by
`tools/post_build_gate_probe.ps1` and by the resolvers themselves inside the acceptance suites:

- authorized set **RX 5 / TX 3**, gates `EnableRxTranslation=True`, `EnableTxTranslation=True`, and
  `profile.Create(…, false, false)` still yields exactly 5 / 3 with `Disabled.Tx.Count = 0`;
- broad table **RX 470 / TX 471 kept**, manifest rows excluded by the chain guard **RX 164 / TX 162**, and
  **0 approved pairs displaced by the broad table** — read out of the 06:47 `bin/AgentServer.exe` by
  `tools/post_build_gate_probe.ps1`, not restated. `tools/explain_broad_mapping_walk.js` on the current source
  reports, verbatim: `manifest rows=735 nonIdentity=633`, `RX kept=470 excluded=164 (dupKey=8 chain=164) demanded-seeded=4`,
  `TX kept=471 excluded=162 (dupKey=14 chain=162) demanded-seeded=11`. Task 14.7 moved three of those numbers and
  they were the whole cost of the Shu routing: `eServer_CHANNEL_INFO_REQ` became an *identity* row (`1811→1811`),
  identity rows leave the nonIdentity population by definition (634→**633**), and the Shu row that had been
  excluded on that key became kept — so each direction lost one exclusion and gained one keep, which is why
  **kept was still 470/470 then**: no live mapping was evicted to route Shu, and the five routing scenarios of
  `tools/run_task14_7_acceptance.js` measure the counterfactual (legacy-1979 = 470/470/**165/164**), the applied
  native-1811 state, the rejected made-up-1961 candidate (**471/471**, which would have grown the table) and an
  815 collision control, compiled-vs-mirror equal in all five. The tenth demand did not move them either: each
  demand converts one refusal into a keep and drops exactly one rival, so the totals stay 470/470 by
  construction, and `dupKey=10` (was 9) is the tenth rival showing up as a duplicate key rather than as a
  smaller kept set. **Task 14.8's four demands broke that coincidence in one direction, and the honest way to say
  it is that TX now keeps 471**: 14.8's demands still each cost exactly one manifest row — `--displaced` reports
  `cost=1` for all thirteen of the one-row demands and `cost=2` only for the 14.1 `RX 810→80` pair — but three of
  TX's rivals (`COUPLE_CHECK_PROPOSE_INFO_ACK 1685→1345`, `COUPLE_UPDATE_USER_COUPLE_INFO_ACK 737→619`,
  `TALESKNIGHT_REINFORCE_UNIT_ACK 1393→140`) were already chain-vetoed shapes rather than live keeps, so TX gains
  a keep without losing one; RX stays 470 because its rival, `STORAGE_GIFT_ITEM_ACK 1080→1648`, was a keep. The
  instrument re-measures all of it on every sweep, and `tools/run_task14_8_acceptance.sh` re-asserts each rival
  still costs exactly one row;
- `Rx.Resolve(1456)=345`, `Tx.Resolve(1071)=1544`, `Rx.Resolve(217)=716` from the binaries, and all fourteen demand
  rows read back out of the compiled resolvers in the acceptance suites: `Rx.Resolve(810)=80`,
  `Rx.Resolve(1789)=142`, `Rx.Resolve(1967)=1955`, `Tx.Resolve(1435)=1438`, `Tx.Resolve(971)=1913`,
  `Tx.Resolve(778)=1623`, `Tx.Resolve(171)=1937`, `Tx.Resolve(1335)=1727`, `Tx.Resolve(197)=1731`,
  **`Tx.Resolve(1408)=716`** — the last one asserted by name as check A12 of the inventory suite at
  [tools/tests/Task14InventoryRoutingAcceptance.cs:315-320](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14InventoryRoutingAcceptance.cs#L315),
  with A13 proving the displaced rival `716` is no longer a TX key and A14 proving the request side
  `118 → 1956` is untouched — plus the purchase answer path `Tx.Resolve(656)=157`. **14.8's four were read back the
  same way against the 03:29 `bin/AgentServer.exe` itself, and 14.8-B re-read all of them plus the fifth from the
  06:47 binary**, through the shipped `ProtocolProfile.Create(…, true, true, true)` that `ClientConnection` calls at
  [:98](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L98):
  `Rx.Resolve(1648)=351`, `Tx.Resolve(676)=1685`, `Tx.Resolve(221)=737`, `Tx.Resolve(140)=1332`,
  **`Tx.Resolve(993)=2040`** — and the read-back is now a standing part of
  `tools/post_build_gate_probe.ps1`, which enumerates `DemandedRxPairs` / `DemandedTxPairs` by reflection and prints
  **`demands resolving as shipped = RX 4/4 / TX 11/11`**, so a demand that fails to survive compilation cannot be
  missed by a hand-written list. The two
  DW-024 numbers on the same binary came back `Tx.Resolve(256)=256` (still untranslated, as registered) and
  `Tx.Resolve(1035)=256` (the live notice route, still there). Two of the displaced rivals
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

The authoritative delivery sweep for Task 14.7 is the shipped runner's own output, not an ad-hoc script:
`bash tools/run_task14_1_sweep.sh`, finished **2026-11-18 00:26 Thailand**,
[transcript](file:///C:/Users/PC/AppData/Local/Temp/task14_1_final_sweep_post_task14_7_final_20261118T002627.log)
(464,212 bytes) — **43 runner verdicts: 38 PASS, 3 FAIL, 2 SKIPPED, 0 unexplained reds**. The count moved 42→43
because the Shu suite finally has a `.sh` runner and is therefore inside the glob it used to escape; the three reds
are the same three historical guards that refuse an already-armed tree, each quoted verbatim in §16.6 of the Shu
report: `run_increment22_scratch_dryrun.sh` (`PREFLIGHT FAILED: expected 2 empty approval lists … found 0`),
`run_increment24_scratch_dryrun.sh` (refuses to overwrite the rx=4/tx=2 record with today's rx=5/tx=3) and
`run_increment24_validation.sh` (the record describes a **DORMANT** tree, this tree is **ARMED_APPROVED**). Their
current-state counterparts, `run_increment25_scratch_dryrun.sh` and `run_increment25_validation.sh`, both pass. The
two SKIPPED are `tools/run_increment22_mutation_controls.sh` (the owner's standing exclusion — `T13-22`, never
reported as passing) and `tools/run_task14_1_sweep.sh` itself (running itself would recurse).

**The authoritative sweep for Task 14.8 is a later instance of the same runner**, finished 2026-11-18 03:51
Thailand after the 03:29 build, [transcript](file:///C:/Users/PC/AppData/Local/Temp/task14_1_final_sweep.log)
(480,159 bytes) — **44 runner verdicts: 39 PASS, 3 FAIL, 2 SKIPPED**. The count moved 43→44 because this increment
gave the item-answer suite its own runner inside the glob; the three FAILs are the same three DW-016 historical
guards quoted above, and the two SKIPPED are the same two. An earlier pair of instances of this runner had been
writing the **same** `${TEMP}/task14_1_final_sweep.log` concurrently and the tally read 54/9/3, which is a
contaminated transcript and not a result; the sweep is therefore run as one serial instance from here on, and the
two runners that turned red for a real reason (`run_increment8_acceptance.sh`, `run_increment9j_regression_table.sh`)
were root-caused to one guard, repaired without relaxing it, and both return `RESULT PASS` in the serial transcript
above; the increment-8 suite itself is 16/16.

**The authoritative sweep for 14.8-B is a third instance of the same runner**, finished **2026-11-18 08:08 Thailand**
as one serial instance, [transcript](file:///C:/Users/PC/AppData/Local/Temp/task14_1_final_sweep_post_14_8B_20261118T080822.log)
(487,406 bytes, preserved under its own name because `${TEMP}/task14_1_final_sweep.log` is the single path the runner
owns and the 03:51 instance above has therefore been overwritten) — again **44 runner verdicts: 39 PASS, 3 FAIL,
2 SKIPPED**, with 14.8 at **98 checks**, 14.1 at **72**, 14.2 at **117**, 14.3/4 at **105** and the TX collision proof
at **90/0**. The same overlap the 03:51 paragraph had to disclose recurred tonight in a sharper form: two instances
ran against each other again, and because `tools/run_tx_collision_proof.sh` compiles to the fixed path
`${TEMP}/tx_collision_proof.exe`, one instance replaced the file while the other was exec-ing it, so that runner came
back **exit 127** — "not found", not a failed assertion — and the shared transcript carried **69** `RESULT` lines for
44 runners. The tally in that transcript was discarded, the collision was root-caused to the shared temp path, and
the runner is `RESULT PASS` in the serial instance cited here. Nothing was re-pinned to obtain that: the only rule
changed is that this sweep runs one at a time.

Against the shipped source the suites measure **14.1 = 72 checks**, **14.2 = 117**, **14.3/14.4 = 105**, Increment 21
rehearsal = 77, and the Task 14.7 suite as five routing scenarios × 30 checks plus dispatch **29**, data-truth **23**,
fabrication gates **37** and the new census-instrument **13** — with two controls that are proven to bite rather than
decorative: deleting the shipped `default:` arm from a scratch copy fails the dispatch stage (exit 5), and
re-hardcoding `answers on raw 850` into the census generator fails `census-instrument` (13 checks, 1 failure,
exit 1). The tally method is unchanged: `LC_ALL=C grep '^RESULT' … | awk '{print $2}' | sort | uniq -c` over the
transcript counts verdict lines only, and a `RESULT:` check-tally line printed by a suite about itself is not a verdict.

Because "no test was weakened" has to be checkable rather than asserted: Task 14.7's expectations moved only where
the *measured* corpus moved. The two corpus guards that had been left red at 4,804 rows went green only after their
censuses were regenerated **by their own generators** over the current register — the frozen historical census files
were not edited, and the post-14.7 census is a new file rather than an overwrite of the committed one. Where a pin
described a file that this increment legitimately changed (Room enum copy, `LoginPathRegister` citation ranges, the
`ClientConnection.cs` coordinates shifted by the +3-line `default:` arm), it was re-pointed to verified content, and
`citation_integrity_acceptance.js` went from 73/1 to **74 passed / 0 failed** by *adding* two superseded coordinates
to its stale-value veto, so the next drift fails loudly instead of being forgiven.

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

1. **Live session (`LIVE-1`)** — what remains now needs the **22:54** binaries specifically, because that is the
   only build carrying the `default:` arm for unnameable Shu inners and the nine data-truth repairs. The builds
   before it have answered a great deal: the check-in reply is observed on 1731 on **12** connections and the retry
   storm is gone, the attendance claim refusal is in an Error log, shop refusals reach the wire with reason codes on
   **9** (`37`) and **5** (`4`) exchanges, 24 `usp_item_On` refusals were temporally attributed to item 58018, the
   wardrobe answer now leaves on 716 on **5** connections, and Shu translates in both directions on **9**.
   The open procedures are §12 of the 14.1 report (bag rendering, and the unequip → **relog** half that separates
   B1 from B2 — the answer must be seen arriving on wire 716), §12 of the 14.2 report (the six shop checks,
   ending on the answer arriving on S->C 157 and the four replies on 1913/1623/1937/1727), the two untested 14.4
   steps (legacy 2298/2299 round trip, and the server-setting behaviour the displaced rival used to own), the
   **Shu walk of §15.6** (Login/Lobby and Channel Info on 1811 first, then the list/status render and inner 15 with
   the reply on **1979** — including whether the stored Shu name now displays correctly, which is the visible half
   of the CP874 name repair, and whether the unnameable inners start appearing in the Agent log), and the Lobby
   walk. It needs the owner's Client only, and mutation scenarios need `SHU-DB` first.
2. **The eleven rivals the ten demands displace.** Each is a configuration-selected-table change, not an
   owner-authorization change — `ApprovedRxEntries` / `ApprovedTxEntries` stay the owner's record (5 RX /
   3 TX) and `tools/approved_activation_set.js` still reports `ARMED_APPROVED`. Listed by name because each
   one is deliberately dropped, and the owner may value the rival. **Task 14.7 spent no rival** — its Shu routing
   came from re-keying Channel Info to an identity row, so the one thing here an owner might still want to veto is
   that re-key itself (`1811→1811` at [R187237OpcodeTable.cs:608](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L608)
   + [Opcodes.cs:436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L436)):
   it moves no observed frame — the request is still answered and the ACK still leaves on 693 — but it does change
   what `mapping_applied` says for Channel Info, from `1811→1979 map=yes` (2 rows, 2026-11-13) to
   `1811→1811 map=no` (3 rows since 2026-11-16T15:27:40Z), because identity pairs leave the walk by design:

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
   | `TX 716→217` | `GET_SERVER_TIME_REQ` | `TX 1408→716` | 0 at selection; **5 today, and all five are the demand's own reply** |

   The key side is the number that decides whether a pair can fire at all, and ten of the eleven have still never
   appeared in the register — re-measured row by row against the current **6,617-row / 44-connection** corpus
   (`C->S 80 / 685 / 142`, `S->C 565 / 1132 / 1585 / 2021` and `S->C` logical `1623 / 1937` all = **0 rows**), not
   carried over from the 4,226-row / 31-connection corpus the first eight were chosen against. That is what
   made the rivals spendable. The eleventh has changed, and changed in the direction that proves the demand works:
   `TX 716→217` spends outbound wire 217, which still appears **0** times as an S->C number (its **36** rows are
   all C->S and all `map=yes`, the request side of the same number resolved by the RX map this set does not touch),
   while its *key* side — S->C 716, empty when the pair was spent — now carries **5 rows, every one of them
   `map=yes` and produced by `TX 1408→716` itself**. A spent rival's key being reused by the demand that replaced it
   is the intended outcome, not a contradiction of the selection. Stated with equal care, the *value* side is not uniformly empty: six rivals emit a
   number that does carry traffic — C->S 810 = **34 rows / 34 connections, 13 of them now translated**, which is the
   14.1 bag demand working; C->S 428 = **34 rows**, the unnamed request behind `428-1`; S->C 971 = 21 rows and
   S->C 1335 = 3 rows, both shop replies leaving un-translated, i.e. the defect the demands repair;
   C->S logical 1967 = 18 rows, the one-day-mission request `RX 1967→1955` re-addresses; and S->C raw 197 =
   22 rows / 22 connections. In all six the traffic is carried by the **demand**, not by the rival named in the
   first column: every one of those frames arrives `map=no`, the number stamped by the packet itself, so none of
   them was produced by the displaced pair — which is why E13 could call the check-in displacement a move of no
   observed frame. Each drop is named at its demand in
   `BroadTestMappingSet.cs`, and both earlier censuses carry **both sides** of every rival wire
   (`Task14_2_shop_wire_census.tsv` / `…_post_activation.tsv` for the first eight,
   `Task14_3_4_lobby_systems_census.tsv` for `RX 1793→1967` and `TX 2021→197`), so the key-side / value-side
   distinction is re-derivable rather than asserted; the newest rival is re-derivable from the register by the
   two counts quoted in this paragraph.
3. **`SHU-DB` — the Shu database proposal, P1–P10, and it is now the only Shu item awaiting approval.** §13's
   A/B/C routing decision is **closed and superseded**: 14.7 applied neither A nor B but re-anchored
   `eServer_CHANNEL_INFO_REQ` to the client's own **1811** at
   [AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs:436](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/Opcodes.cs#L436),
   which spends no rival (§2's row and `SHU-1` in §5 carry the measured cost), and the three C# fake-success sites
   that B would have had to carry were repaired in the same increment. What still needs the owner's ruling is the
   half this session was forbidden to touch: [`Task14_7_Shu_Database_Proposal.md`](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/Task14_7_Shu_Database_Proposal.md)
   states **P1–P10** — headed by `buyItem` calling `giveItem` without reading `usp_subtractByType`'s
   insufficient-funds return, then non-branch `useItem` consumption, transactions left open on early exits,
   `deleteItem` failure invisible to the caller and the nested `START TRANSACTION`/`COMMIT` — each with its source
   citation, impact, staging acceptance step, migration order and **rollback**, and all ten are **NOT EXECUTED**.
   No DB connection was opened, no procedure run, no schema or row changed and no table or column invented; the
   starter dump was read as text. Until at least P1 lands on staging, criterion 11 ("no fake data / success") is
   not satisfied globally and the Shu mutation scenarios — purchase, hatch, manager, gift — cannot be judged from
   a client screenshot, because a success reply in that environment does not mean the debit happened.
   **`SHOP-LIMIT-1`'s "did the item actually land" half is the same unapproved DB question.**
4. **`REDACT-1`** — whether the 44 unmasked `Log.` account lines, including the 3 in the shared catch-all,
   should be routed through `CaptureRedactionPolicy.RedactAccount`.
5. **`CAPTURE-1`** — permission to change the dump instrument (per-(direction, opcode) row budget, task #201)
   so that bodies survive a session. Its severity has now dropped twice by itself: the shop bodies that do survive
   decode **77 of 77** paired requests at the current census (55 of 55 at 14.6), because the check-in hammering that
   filled the rotations was itself a defect that has been repaired. But the retention hole is measured, not
   theoretical — **25,402 frames covering 10 of the 44 register connections**, two connections holding 66.8 % of
   them — so `BODY-1`'s reply half and any future Shu inner-22/23 identification still cannot be closed by a later
   increment without it.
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
12. **A second database question, asked of Shu by 14.6, has been answered by removal rather than by approval —
    and that is itself the thing to confirm.** §13 action 3 used to ask whether the write-on-login behaviour
    (`EnsureCurrentShuSelected` and the `ClampShuStatusValues` UPDATEs at `ShuSystemHandle.cs:499` / `:587`) was
    intended legacy behaviour or an earlier emergency patch. Task 14.7's read-only-hydration repair settled the C#
    half on evidence: `git show HEAD:…ShuSystemHandle.cs` has **3** `UPDATE` statements and the working file has
    **0**, both methods are gone, cached selection now comes only from a returned `state==1`, and the fallback
    status array that fabricated `{240,100,1000,412799}` was deleted with it (§15.3, §10 of the recovery report).
    What the owner still has to rule on is whether any of that behaviour should come **back** — and if it should,
    its home is a `usp_shu_*` procedure, which is **not** among P1–P10 and would need its own proposal. Recorded as
    an ask, not attempted: this session wrote no SQL and created no procedure.
13. Everything else stays as the four §8 sections said: §8 of the 14.1 report is **None**, §8 of the 14.2 report
    is **None**, §8 of the 14.3 report is **None** and §8 of the 14.4 report is **None**. `DB-1` and `SHU-DB` are
    the only two database exceptions, both raised by 14.6's readings rather than by those four priorities and both
    still open after 14.7, which changed C# and instruments and no database object — §2's Database Safety rule and
    §7.6's "Database access remains READ-ONLY" keep the no-database-change default for 14.5 too.

---

*Written under Task 14 §7 — *Required Deliverables* in the 2026-11-14 document, whose §7 `:509` names this exact
file — and under §14 *Required Reports* of the 2026-11-15 document, plus §4 of Task 14.7, which asked for a
recovery implementation rather than another audit and is what moved this document from "decision awaiting owner"
to "change awaiting a boot". Does not claim the project
is playable: R187237 reaches the Lobby as far as a live
session can prove; the bag, the shop, the item-attribute request, the check-in reply and **Shu in both directions**
are **routed** at the compiled level, and the owner's sessions since have been measured carrying traffic on all of
them — the check-in answer on wire 1731 on **12** connections where the same client had previously re-asked
**22,377** and **21,553** times, the wardrobe answer on 716 on **5**, and `1979 ⇄ 850` translated on **9**. That is
a capture observation, not level 6, and not a claim that any panel rendered: no
wardrobe opening, completed in-client purchase, farm entry, check-in claim or **Shu transformation** has been
confirmed by the owner's live report; the 63 not-refused purchase replies above are packet evidence only, and
**37 of the 49** captured Shu requests in this corpus were never answered on their own wire within a second.
**Shu's routing is closed; Shu is not.** Task 14.5 stays blocked behind `SHU-DB` (P1–P10 unexecuted, so "no fake
success" is not satisfied where money and items move), `SHU-INNER-22-23` (two of the busiest Shu inner numbers on
the wire have no name in any evidence this session is allowed to read) and the first boot of the **22:54**
binaries; the farm stays un-reached by a measured refusal that
Task 14 (2026-11-14) §1 `:37`-`:38` forbids papering over — "Do not replace existing systems with simplified mock
implementations", "Do not silently remove legacy functionality to make a test pass" — and that the 2026-11-15
document's §8 Track E `:436`-`:437` repeats as "Do not: … Invent alternate Farm opcodes … Fabricate Farm
responses", not by an omission. Nothing in 14.7 was obtained by relaxing one of those: the two corpus guards that
were red went green only when their own generators re-rendered over the current register, the frozen historical
censuses were left red rather than edited, and the suite that could have been quietly kept outside the sweep was
given a runner so the sweep counts it.*
