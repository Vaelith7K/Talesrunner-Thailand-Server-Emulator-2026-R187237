# Development Priority Roadmap — system order

Supersedes the *priority-number* ordering of Task 14 for planning purposes only. Opened 2026-11-18 by the Owner's
*Development Priority Reorganization* decision. The historical, increment-level roadmap
[`Task13_R187237_Full_Completion_Roadmap.md`](../Task12/Task13_R187237_Full_Completion_Roadmap.md) and the living
status document [`Task14_Overall_Progress.md`](../Task14/Task14_Overall_Progress.md) are **not** rewritten by this
file; they remain the evidence record. Where this file and they disagree, they are history and this file is the
current plan.

Owner decisions that shaped this ordering:

- **Shu is deferred, not deleted.** Its current usable functionality is preserved; see
  [`Deferred_Work_Register.md`](Deferred_Work_Register.md) DW-001…DW-006 and DW-018.
- **Shu Survey / Exploration is permanently excluded** and must not be modified, enabled, refactored or restored
  under any circumstances (DW-003).
- **The Shop intermittent purchase issue is carried forward** into the Shop checkpoint, not dropped (DW-009).
- Systems are not reopened without concrete regression evidence or an Owner-reported bug, and no system is
  `COMPLETE` on source inspection or a successful build alone.

---

## 1. System order and status

| # | System | Status | Basis (evidence, not assertion) | Register links |
|---|---|---|---|---|
| 1 | Protocol / RX-TX / Dispatcher / Login / Lobby | **LIVE-TESTED, FORMAL CHECKPOINT NEVER RECORDED** — not reopened | The Owner's own sessions passed Login → Character → Lobby and went on to test bag, shop, farm, check-in and Shu screens; 46 register connections, the armed `RX 5 / TX 3` authorized set and the `470 RX / 471 TX` broad walk are the transport that made those tests possible | — |
| 2 | **Inventory / Item / Equipment / Avatar** | **OWNER-BUG ROUND DELIVERED 2026-11-18 — awaiting the Owner's `PASS` / `BUG` / `WAIT` / `SKIP`** | The Owner's live test of the 14.8 checkpoint returned 6 `PASS`, 2 `BUG` (cube **Store**, **Equip/Unequip**) and Trade `NOT APPLICABLE`. That round shipped four source repairs (a cube store guard, an equip-refusal answer, the removal of a swallowed first equip request, four `IsDBNull` guards on the gift-list reader) plus the route BUG-1 needed (`TX 993 → 2040`), so the shipped broad table now carries **4 RX / 11 TX** literal demands. Of the eleven scoped functions: **seven are live-observed in the Owner's own boots** — F1, F2, F3 and F5 from before this round, and F9, F10, F11 from the two boots of the binaries carrying this round's demands (`03:29`: `1685→676`, `737→221`, `1332→140`, `716→1408`, `1815→522`; `06:47`: `2040→993` plus `737→221`, `1332→140`, `716→1408`); F7 is routed and has **0** post-build observations (the trade request has never been sent on a booted binary that carries the demand); F6 has no server-side request to route at all; and two are refused on evidence (F4, F8). Player-to-player trade does not exist in this product, so no function waits on it. **What those boots are and are not:** they are Level 5 (Server Startup) with the Owner's frames in the register, recorded here as measurements of what the server sent — the Owner's own `PASS` list is the only Level 6 in this document, and the 06:47 boot answered the equip request with a refusal rather than an equipped item, so it proves the answer travels, not that the BUG is closed | DW-007, DW-012, DW-019…DW-027 |
| 3 | Shu | **DEFERRED by Owner decision 2026-11-18** — usable parts preserved | Routing is Runtime-Observed on 9 connections in both directions; inner 22/23 unnameable; 37 of 49 captured Shu requests unanswered within 1 s; DB P1–P10 NOT EXECUTED; the 22:54 binaries have never been booted | DW-001…DW-006, DW-018 |
| 4 | Shop | **NEXT AFTER THE ACTIVE SYSTEM**, issue #DW-009 carried in | Purchase enforcement is observed live (77 paired request/ACK exchanges, 63 with no failure code, 9 refused reason 37, 5 reason 4) and the Owner reports Shop works overall **but sometimes a purchase gets no apparent response**. 14.8's sweep also found an unreported defect in this system's scope: the payment-page answer arrives on the notice wire (DW-024) | DW-008, DW-009, DW-024 |
| 5 | Farm / Public Park | **BLOCKED — measured refusal** | Adopting the farm request's number would evict pairs that translate today (34 of 44 connections); the client's two park numbers have no server-side counterpart at all | DW-010 |
| 6 | Hot Time | **NOT STARTED** | No source investigation performed for this system yet | DW-017 |
| 7 | Events | **NOT STARTED — deferred behind the reordering** | Task 14.5 remains gated; the client's mission/quest/emblem requests are visible untranslated in the register | DW-014 |
| 8 | Quest / Mission / Guild / Friend / Emblem | NOT STARTED | e.g. `C->S 1886 QUEST/Mission list`, `862 FAMILY_GET_FAMILY_INFO_REQ`, `1560 EMBLEM_USER_INFO_LIST_REQ` all arrive with `map=no` | — |
| 9 | Room / Matchmaking / Competition | NOT STARTED | Room opcode alignment was audited in Task 12/13; gameplay paths are untested | — |
| 10 | Gameplay / Result / Reward / Persistence | PARTIAL / NOT CHECKPOINTED | Check-in rewards answered on wire 1731 (12 connections) but reward schedule correctness is Owner data | DW-011 |
| 11 | Full Integration / Regression / Release Verification | ONGOING | `tools/run_task14_1_sweep.sh` 44 verdicts, one serial instance finished **2026-11-18 08:08 Thailand**: 39 PASS / 3 FAIL (DW-016's historical corpus guards, explained not silenced) / 2 SKIPPED (the owner-excluded inc22 mutation controls, and the sweep's own recursion guard); Release 2026-11-18 **06:47** (the Owner-bug round's rebuild — 0 errors / 123 warnings) **was booted**, by the Owner at 07:00:10–07:04:17 on connection `676cbb79-000001` (188 register rows), and the earlier **03:29** build was booted at 04:20:56–04:26:58 on `34e75466-000001` (199 rows) — Level 5 frames for both are §7 item 4, Level 6 belongs to the Owner alone | DW-015, DW-016, DW-023 |

---

## 2. Why Inventory / Item / Equipment / Avatar is the next system

The selection rule is mechanical: *if the system has not passed its Owner Checkpoint, it is next; if it has, do not
repeat it — proceed to Shop.*

Checking the record for any Owner Checkpoint of this system returns none. What exists instead is a set of
**per-priority slices** delivered under Task 14 (14.1 bag, 14.6-B2 wardrobe reply, plus Task 12's `GET_AVATAR`
pairs), each of which was delivered inside a report about a *different* priority and none of which was submitted as
a 10-item system checkpoint with a `PASS` verdict from the Owner. The system's own open functions are still
recorded in its report — `H2` (the shipped bag header writes widths `2,4,1,2,2` where the client's CSV row describes
four fields), `H3` (paged replies echo the broadened `position`), `C1` (equipment `usp_item_On` failures), `DB-1`
(unequip persistence scope) and the durability/repair ownership question. A system with unrecorded checkpoints and
open functions has not passed. Therefore **step 2 is the active system**, and step 4 (Shop) is queued behind it with
DW-009 attached.

---

## 3. Function list for the active system (scope of the checkpoint)

| Fn | Function | Entry point today | Status entering this increment | After Task 14.8, measured |
|---|---|---|---|---|
| F1 | Bag / owned-items list (request + paged reply) | `C->S 810→80`, `S->C 1438→1435` | Routing live-observed; header-shape question H2 open | Unchanged and still routing (14 mapped bag requests, 14 mapped replies in the register); H2/H3 remain open — no width was invented |
| F2 | Per-item attribute / detail request | `C->S 1967→1955` | Routing live-observed (11 connections) | Still kept; 12 mapped observations now. Its reply pair (`TX 1697→1675`) is kept by the walk without a demand |
| F3 | Equip / unequip (item On/Off) | `eServer_ITEM_ONOFF_*` | Reply routing repaired in 14.6; C1 failures and DB-1 persistence open | Routing unchanged (`C->S 118→1956` on 20 connections, `TX 1408→716` on 7, re-measured tonight at 7,205 rows / 47 connections). **The Owner's BUG-2 had two code causes and both are removed**: `Handle_ItemOnOff` discarded the first equip request of every session for item 58018, and a procedure refusal answered nothing at all so the client re-sent forever — refusals now answer with the state the item is really in ([MyRoomHandle.cs:2139](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L2139)). `usp_item_On` still refuses 58018 because the account holds no row for it (C1 / DW-012), and unequip persistence stays DB-1 / DW-007. **Both boots answered it live**: on the 06:47 binary the Owner's session carries **16,301 `C->S 118 → 1956` requests and 16,301 `S->C 716` answers, 0 unanswered** — which proves the silence is dead and, in the same frames, proves the client loops forever on a refusal it is told about (**DW-027**) |
| F4 | Use item (consumable) | `ItemHandle` use path | Traced for Shu DB only; inventory-side behavior not measured | Still not routed by this increment: the extended form (`eServer_USE_ITEM_EX_REQ/ACK` 1663/738) names no opcode here and was never observed (0 rows), so nothing was demanded — DW-021 |
| F5 | Avatar / appearance load (`GET_AVATAR_REQ/ACK`) | `RX 1800→1203`, `TX 1555→71` | In the Owner's authorized set, translating on every connection | Untouched — the Owner's authorized 5 RX / 3 TX record is still exactly 5 RX / 3 TX |
| F6 | Item move / sort / expand slot | not yet enumerated | Unknown — this increment measures it | **Measured absence**: no move/sort/expand/position request exists in the manifest for this domain and none was ever observed on the wire, so there is no route to repair and no packet to invent |
| F7 | Drop / pickup / trade | not yet enumerated | Unknown — this increment measures it | Trade request routing stands on its own evidence: `RX 1648→351` puts `EXCHANGE_SYSTEM_EXCHANGE_REQ` in front of `ClientConnection.cs:1167` (7 previous connections misdispatched it as `STORAGE_GIFT_ITEM_ACK`), its reply pair `TX 526→1702` was already kept, and `GET_USE_INFO` (740→1422 / 416) translated before this increment. **Completion is not a condition of this checkpoint**: the Owner states this product has no player-to-player trade — the only trade is Random Trade with the Server, which is Database-related work (DW-022) |
| F8 | Durability / repair | `repairType` unknown | DW-012 BLOCKED, no invented type | Confirmed and re-measured: `C->S 166` is live on 35 connections and has **no** manifest row, no `eServer` opcode and no handler, so it stays refused — DW-020 |
| F9 | Cube (item cube) open / info / accept | `eServer_ITEMCUBE_*` | not previously in scope | Cube info already translated both ways before this increment (`C->S 1253→610` map=yes, `TX 443→414` map=yes — 1 observation each). Cube open request already translated (`C->S 958→1470`, map=yes), and its answer is the pair this increment repairs: the one measured cube-open answer left on wire 676, which this client names `eServer_RESET_NOTIFY`, and `TX 676→1685` moves it to the client's own cube-open wire. `ACCEPT` (`271`/`890` in, `522`/`1815` out) is **now observed both ways** — the Owner's 04:22 boot carries four request/answer pairs, every one answered result `0` = `eCUBE_ACCEPT_RESULT_OK`, and three of them are store attempts (`accept1 = 0`, items 21, 21, 22) each followed within 20 ms by a warehouse-list frame one 24-byte row longer than the last (38 → 62 → 86 → 110 bytes, the list's own count field reading 1 → 2 → 3 → 4). **This is also where the Owner's BUG-1 (Store) was fixed**: the store branch of `usp_itemcube_accept` deletes the cube row at starter SQL:38412 and only then signals `Invalid count` for a stack of anything but one (38419-38423), with no transaction around the two, so asking it destroys the item and stores nothing — a **real loss path, but not the one this session hit**: those three stores returned OK and wrote their rows, which makes the routing the confirmed operative cause and this guard **preventive**. The handler now refuses that attempt before the procedure is called and answers the same `DB_ERROR` with the cube row intact ([CubeHandle.cs:102](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/CubeHandle.cs#L102)); the procedure itself is proposal DW-025, **not executed** |
| F10 | Costume bookmark and XP panel answers | `eServer_FASHION_COORDI_KING_BOOKMARK_*`, `eServer_GET_EXP_*` | not previously in scope | Repaired by `TX 221→737` and `TX 140→1332`; both answers had been leaving untranslated on wires this client names as `eRoom_ASSAULT_MODE_EAT_ITEM_ACK` and `eServer_TALESKNIGHT_REINFORCE_UNIT_ACK` (35 connections each). **Both are now live**: `S->C 737→221` / `S->C 1332→140` appear `map=yes` in the 03:29 boot at 04:20:56.166 / 04:20:56.355 and again in the 06:47 boot at 07:01:54.182 / 07:01:54.468 Thailand |
| F11 | Warehouse / storage list | `eServer_STORAGE_ITEM_LIST_ACK` | not previously in scope | **Routed by the Owner's BUG-1 round**, which reversed this row's earlier measured refusal: the list left on 993 with `map=no` on **36 of the 46 connections** (13,222 dump frames) while the client's own 2040 had **0** rows, so `TX 993→2040` was demanded and the disclosed cost is that `TX 200→993` — live exactly **once** in 7,017 rows — is displaced (DW-019, named by `LoginLobbyActivationRehearsal` A02c3). **Now live on the client's own wire:** the 06:47 boot answers 6 list requests with 6 `S->C raw 2040 logical 993 map=yes` frames (110 B = 4 rows) and **0** on `993 map=no`, where the 03:29 boot put all 13,115 of that session's answers |

---

## 4. Checkpoint protocol in force

Work continues inside the active system without mid-system confirmation requests. At the end of the system a
10-item delivery is produced (scope, X/Y functions fixed, whether every function in scope was fixed, changed files,
tests passed/failed, Release build, server startup status, client verification status, functions still incomplete,
exact next Client test instructions), then the Owner answers `PASS` / `BUG` / `WAIT` / `SKIP`. No system is declared
`COMPLETE` while scoped functions remain unresolved or unverified, and a non-response is never read as `PASS`.

---

## 5. Inventory / Item / Equipment / Avatar — Owner Checkpoint, delivered 2026-11-18

Answer the ten items below with `PASS`, `BUG`, `WAIT` or `SKIP`. Nothing in this section is a claim that the
system is complete; item 3 says explicitly that it is not.

**1 — Scope.** The eleven functions enumerated in §3 for this system, in the R187237 client only. One
production file was touched: the configuration-selected broad test table. No handler, serializer, packet
layout, opcode value, stored procedure, table, row or reward was written, and the Owner's authorization record
is still exactly RX 5 / TX 3 / permitted 8 (`tools/approved_activation_set.js`, re-checked by the suite as F01/F02).

**2 — Functions fixed.** Four demanded pairs were added, each with its capture citation and the rival it
displaces named in the source: `RX 1648 → 351` ([BroadTestMappingSet.cs:116](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L116)),
`TX 676 → 1685` ([:213](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L213)),
`TX 221 → 737` ([:230](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L230)),
`TX 140 → 1332` ([:246](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L246)).
That repairs **F7** (trade request — 7 connections previously misdispatched it as `STORAGE_GIFT_ITEM_ACK` at
[ClientConnection.cs:1167](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1167)),
**F9** (cube-open answer — it left on 676, which this client names `eServer_RESET_NOTIFY`, while
[ClientConnection.cs:1276](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Network.Connection/ClientConnection.cs#L1276)
had run correctly) and **F10** (costume-bookmark and experience answers — 35 connections each were answered
under a Room eat-item number and a TalesKnight unit number). **F6** is closed differently: measured absence —
no item move/sort/expand request exists in the manifest or on the wire, so there was no route to repair.
**F1, F2, F3, F5** keep the routing delivered in 14.1 / 14.3 / 14.6 and are still live-observed (bag 14 rows
request + 14 reply, attribute 12 + 12, equip 18 + 5, avatar on every connection).

**3 — Was every function in scope fixed? NO.** Three are unresolved and registered rather than repaired:
**F4** (use-item extended form names no opcode here — DW-021), **F8** (durability `C->S 166` has no manifest
row, no `eServer` value and no handler — DW-012 / DW-020), **F11** (warehouse list: demanding the client's own
`TX 993 → 2040` evicts a notify pair that answers live — DW-019). Two more are routed but unverified: F7's
completion writes through `usp_exchangeSystem_Exchange` with the database READ-ONLY (DW-022), and F9's
`ACCEPT` request has never been observed at all (0 rows in both directions).

**4 — Files changed.** Production: `AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs`.
Instruments: `tools/tests/Task14ItemAnswerAcceptance.cs` and `tools/run_task14_8_acceptance.sh` (new),
`tools/check_census_reproduction.js` (new — the byte-identical census compare three runners depended on was
impossible while the Owner tests live, so it is replaced by a claim-keyed comparator that still refuses any
shrinking count and any lost zero-claim), `tools/run_task14_2_acceptance.sh`, `tools/run_task14_3_4_acceptance.sh`,
`tools/tests/Task14ShopPurchaseAcceptance.cs`, `tools/tests/increment8_regression.js` (a fourth, narrower
widening attribution: a frame the shipped table cannot translate at all). Evidence:
`reports/Task14/evidence/Task14_live_findings_census_post_task14_8.tsv`,
`reports/Task14/evidence/Task14_2_shop_wire_census_post_task14_8.tsv`. Docs: this roadmap,
`Deferred_Work_Register.md` (DW-019…DW-024), `Task14_Overall_Progress.md`.

**5 — Tests.** Full runner sweep (`tools/run_task14_1_sweep.sh`, one serial instance, after the build):
**39 PASS / 3 FAIL / 2 SKIPPED**. The three FAILs are the historical guards recorded as DW-016 — `inc22`
scratch dry-run, `inc24` scratch dry-run, `inc24` validation — they refuse to re-pin dormant / RX-4-TX-2
records against the now-armed tree, and relaxing them was not done. The two SKIPPED are
`run_increment22_mutation_controls.sh` (never run, at the Owner's standing instruction) and the sweep
skipping itself. This system's own suites: 14.8 **71 checks**, 14.1 **72**, 14.2 **117**, 14.3/4 **105**,
14.7 **252**, increment-8 regression **16/16** — all exit 0.

**6 — Release build.** `MSBuild TR_SERVER.sln -t:Rebuild -p:Configuration=Release` at 2026-11-18 03:29
Thailand (transcript `%TEMP%/build_148.log`, 30 687 bytes): **0 `: error` lines**, 123 `: warning` lines in the
pre-existing categories, nothing silenced. `bin/AgentServer.exe` 1,680,896 B (03:29:09) and `bin/RoomServer.exe`
764,928 B (03:29:12), both rewritten by this build. No server
process held `bin/` when it ran (the Owner's session had closed), and `bin/settings.ini` was not touched — it
is still 2,654 B @ 2026-11-14 22:26. `tools/post_build_gate_probe.ps1` was re-run against these binaries after
the build and reports `BroadTestMappingSet.RxEntries = 470`, `TxEntries = 471`, `ExcludedRxCount = 164`,
`ExcludedTxCount = 162`, `approved RX/TX displaced by broad = 0`, `identity violations = 0 / 0`, and the four
new routes read back as `Rx.Resolve(1648)=351`, `Tx.Resolve(676)=1685`, `Tx.Resolve(221)=737`,
`Tx.Resolve(140)=1332` — compiled state, measured out of the shipped `ProtocolProfile`, not asserted.

**7 — Server startup.** Not started by this increment; no `AgentServer.exe` process is running now. Starting
it is the Owner's action. **These binaries have never run.**

**8 — Client verification.** **NOT verified, and not claimed.** The register's newest frame is
2026-11-17T20:01:45.209Z, which is before the 20:29:22Z UTC build, so all four new routes have **0** post-build
observations: 0 rows on `S->C 1685`, 0 on `S->C 737`, 0 on `S->C 1332`, 0 rows carrying logical 351 inbound.
The suite proves routing at the compiled resolver boundary and nothing about a client screen.

**9 — Functions still incomplete or unverified.** F4, F7-completion, F8, F9-`ACCEPT`, F11, plus F1's header
questions H2/H3 and F3's `usp_item_On` failures (C1) and unequip persistence (DB-1 / DW-007). One new
out-of-scope finding is registered instead of fixed: the payment-page answer `TX 256 → 794` would evict the
live `NOTICE_MSG_ACK` route — DW-024, Shop's decision at roadmap step 4.

**10 — Exact next Client test instructions.** Boot `bin/AgentServer.exe` (2026-11-18 03:29) with the current
`bin/settings.ini`, log in with the R187237 client, then in one session: (a) open the **item cube** and report
whether the cube result panel appears — before this build its 101-byte answer arrived as a reset notice;
(b) open the **wardrobe / costume bookmark** panel and report whether the bookmark line renders; (c) open the
**experience / level info** panel and report the numbers shown — its 16-byte answer used to arrive as a
TalesKnight unit packet; (d) open a **player-to-player trade window**, put one item in, and report whether the
window answers at all and whether the item actually moves (report both separately — the completion path is
DW-022); (e) regression-check the four paths that already worked: bag, per-item detail, equip/unequip, avatar
appearance. Then send one of `PASS` / `BUG` / `WAIT` / `SKIP`. A non-response is not treated as `PASS`, and
until then roadmap step 4 (Shop, with DW-008, DW-009 and now DW-024 attached) stays queued.

**How this checkpoint closed (Owner live result, 2026-11-18).** The Owner ran it and returned **6 `PASS`** —
cube **Receive**, costume bookmark, experience/level, bag, item detail, avatar appearance — and **2 `BUG`**:
cube **Store** ("กดเก็บแล้วไอเทมหาย ไม่เข้า Storage และไม่เข้า Inventory") and **Equip/Unequip** ("ปัญหาเดิมในหมวด
Avatar ตัวละครและ Costume"). Item (d) came back **NOT APPLICABLE**: this product has no player-to-player trade,
so a trade response is not a condition of anything and instruction (d) is void. The Owner's rule on the rest is
explicit — the `PASS` list keeps its behaviour and is not to be changed without need. Nothing in this section
is rewritten: it is what was asked and what was answered. §6 records the two-bug round that followed, including
the route and the source repairs it shipped and the correction of F11 above, which this section had refused.

**One correction to items 7–8 of this section, made by the Owner's own boot.** Item 7 wrote "these binaries have
never been booted" and item 8 wrote that all four new routes had **0** post-build observations. Both were true of
the register as it stood at 6,818 rows / 45 connections, newest frame 2026-11-17T20:01:45.209Z. The Owner then
booted the 03:29 build and tested on connection `34e75466-000001` from 2026-11-17T21:20:50.197Z to
21:31:32.732Z (199 register rows, 13,115 warehouse-list dump frames), and three of the four demands are now
**runtime-observed with `mapping_applied=yes`** — `S->C 737` at 21:20:56.166Z, `S->C 1332` at 21:20:56.355Z and
`S->C 1685` at 21:22:04.858Z, each pinned as its own `A-demand-TX` row of
[`Task14_live_findings_census_post_task14_8.tsv`](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_live_findings_census_post_task14_8.tsv).
So Level 5 is reached for those three (and Level 6 for the two screens the Owner then passed: bookmark and
experience), `RX 1648→351` remains at 0 rows because no player-to-player trade exists to send it, and the fifth
demand `TX 993→2040` had 0 rows *as of that boot* because it shipped only in the 06:47 build. §7 states the current,
corrected evidence level rather than restating this section's.

**A second correction, one hour later, and it goes the other way.** The Owner then booted the **06:47** build
itself (`Error/20261118_070010_Agent.log`, connection `676cbb79-000001`, 188 register rows, 07:01:44.428 →
07:04:17.049 Thailand), so the paragraph immediately above — written before that session, and correct when it was
written in saying that `TX 993→2040` had 0 rows *as of that boot* — is no longer the current state: **the route now
has a live row**, and every claim in this document that the 06:47 binaries had never run is superseded by §8, which
records that session as measured. The register stands at **7,205 rows / 47 connections**, newest first-seen tuple
2026-11-18T00:04:17.049Z.

---

## 6. Owner-bug round, 2026-11-18 — cube Store and Equip/Unequip

The Owner's Task 14.8 bug directive re-opened exactly two functions of the eleven and forbade touching the six
that passed. Scope of this round, and what each part is evidence for:

**A — BUG-1 (cube Store) root cause.** Two independent halves, both measured before either was changed.
(i) *Routing*: the storage list the client polls after every store left on wire 993 with `map=no` on 36 of the
46 connections (13,222 dump frames) while its own wire 2040 carried **0** rows, so the panel was handed a
number the client CSV reads `eServer_FREE_PASS_INSPIRE_NOTIFY` and could never render — fixed by the fifth
demand, `TX 993 → 2040` ([BroadTestMappingSet.cs:277](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L277)),
whose displaced rival is live exactly once and is named, not buried (DW-019). (ii) *Loss*: the store branch of
`usp_itemcube_accept` deletes the cube row at starter SQL:38412 and only signals `Invalid count` afterwards
(38419-38423) with no transaction of its own, so a stacked item is destroyed and never stored — the handler now
refuses that attempt before the call ([CubeHandle.cs:102](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/CubeHandle.cs#L102))
and the procedure itself is **proposal DW-025, not executed** (the database stays READ-ONLY). Measured afterwards
in the Owner's own frames, (i) is the operative cause and (ii) is **preventive**: the three store attempts on
`34e75466-000001` each answered `eCUBE_ACCEPT_RESULT_OK` and each grew the warehouse list by one 24-byte row
(38 → 62 → 86 → 110 bytes), so nothing was destroyed in that session — the items were in storage the whole time and
only the untranslated wire hid them.

**B — BUG-2 (Equip/Unequip) root cause.** (i) `Handle_ItemOnOff` had been swallowing the *first* equip request
of every session for item 58018 behind a `ChangedTalesBook` flag nothing ever read — 7 client requests against
6 `usp_item_On` refusals in the Owner's 04:20:56 burst; the gate and the dead field are gone. (ii) A procedure
refusal answered **nothing**, so the client re-sent into silence (its sequence byte doubled) — refusals now
answer `!bOnOff`, the state the item is really in ([MyRoomHandle.cs:2139](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L2139)),
which is licensed only because every `SIGNAL` in `usp_item_On` (40500/40521/40526) and `usp_item_Off`
(40452/40460/40465) sits before that procedure's first write. What is *not* claimed: that 58018 should equip.
The account holds no row for it in `tblAvatarUser` or `tblAvatarUserCharacter`, so the refusal is correct and
the remaining question is data provenance (DW-012) and unequip persistence (DW-007). The in-room half of the
refusal path stayed silent on purpose — 0 rows in the corpus show this client taking an `ITEM_ONOFF_ACK` inside
a Room, and that gap is DW-026 rather than an invented packet.

**C — The gift-list reader.** 10,069 `Data is Null` lines across the retained Error logs came from four columns
the warehouse gift loader read with `GetInt32`/`GetString` on NULL-able rows; the four guards now read the same
columns the writer writes. This is the second half of "not entering Storage" being invisible rather than a cause
of it, and it is Source Verified + Offline only.

---

## 7. Owner Checkpoint — the 2026-11-18 bug round, ten items

Answer each with `PASS` / `BUG` / `WAIT` / `SKIP`. Everything below is Level 4 (Release build) + Resolver-Verified +
Offline-Automated. **Nothing here is Live Client Verified**, and no claim below is derived from the build or from an
offline test. One exception, stated precisely: the Owner's own boot of the earlier 03:29 binary is Level 5
(Server Startup) and left register rows, and those rows — not any test — are what items 1 and 8(a) cite.

**1 — Cube Store: root cause and fix.** Two independent halves. *Routing*: the storage list the client re-reads
after every store left on wire 993 with `map=no` — **36 rows on 36 of the 46 connections**, 13,222 dump frames —
while the client's own number 2040 had **0** rows in either direction, so the panel was handed a wire its own CSV
labels `eServer_FREE_PASS_INSPIRE_NOTIFY`. Fixed by demanding `TX 993 → 2040`
([BroadTestMappingSet.cs:277](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L277));
the disclosed cost is the displacement of `TX 200 → 993`, live exactly **once** in 7,017 rows and named by
`LoginLobbyActivationRehearsal` A02c3. This half is no longer an inference: the Owner booted the 03:29 build, and on
that connection (`34e75466-000001`, 21:20:50.197Z→21:31:32.732Z) the store request `C->S 271 → 890` and its answer
`S->C 1815 → 522` are both `map=yes` four times, three of them store attempts (`accept1 = 0`, items 21, 21, 22) each
answered result `0` = `eCUBE_ACCEPT_RESULT_OK`, and each answer was followed within ~20 ms by a storage-list frame
one 24-byte row longer — 38 → 62 → 86 → 110 bytes, count field 1 → 2 → 3 → 4. The server really moved the items;
only the untranslated 993 wire hid them, which makes routing the **confirmed operative cause** of the reported
"item disappears". *Loss (preventive)*: the store branch of `usp_itemcube_accept` calls the cube-row delete
(starter SQL:38412) and only then `SIGNAL`s `Invalid count` for a stack of anything but one (38419–38423), with no
transaction of its own, so a stacked item is destroyed and nothing is stored. That path is a real loss route but is
**not** the one this session measured — every observed attempt carried count 1 and succeeded — so the handler guard,
which refuses such an attempt *before* calling the procedure and answers the same `DB_ERROR` with the cube row intact
([CubeHandle.cs:102](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/CubeHandle.cs#L102)), is
recorded as preventive. Tests: 14.8 section **G**, nine checks (G01–G09), including the procedure's own line numbers
and the table the client reads back.

**2 — Avatar Equip/Unequip: root cause and fix.** Also two halves, both in source. (i) `Handle_ItemOnOff`
discarded the **first** equip request of every session for item 58018 behind a `ChangedTalesBook` flag nothing in
the tree ever read — the Owner's own burst measured it: 7 requests, 6 procedure refusals, 1 vanished. The branch
and the dead field are gone, so every item number now reaches the one path
([MyRoomHandle.cs:1298](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L1298)).
(ii) A procedure refusal answered **nothing**, which is why the client re-sent forever; refusals now answer with
`!bOnOff` — the state the item is really in
([:2139](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L2139)) —
licensed only because every `SIGNAL` in `usp_item_On` (40500/40521/40526, transaction at 40530, first write 40532)
and `usp_item_Off` (40452/40460/40465, only UPDATE 40469) sits before its procedure's first write. No equip rule
was invented and no data was touched. Tests: 14.8 section **H**, ten checks (H01–H10).
**What is not fixed and is not claimed**: that 58018 should equip at all. The account holds no row for it in
`tblAvatarUser` or `tblAvatarUserCharacter`, so the procedure's refusal is correct and the open question is data
provenance (C1 / DW-012) plus unequip persistence (DB-1 / DW-007).

**3 — Source files changed.** Five, all in `AgentServer/`, **92 insertions / 20 deletions** measured by
`git diff --stat` at delivery: `AgentServer.Structuring.Opcode/BroadTestMappingSet.cs` (+39, the fifth demand),
`AgentServer.Packet/MyRoomHandle.cs` (+28, both equip halves), `AgentServer.Packet/CubeHandle.cs` (+17, the store
guard), `AgentServer.Packet/ShopHandle.cs` (+10, the four `IsDBNull` guards at
[ShopHandle.cs:960-963](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs#L960)),
`AgentServer.Structuring/Account.cs` (−2, the dead flag). No handler signature, serializer, packet layout, opcode
constant, stored procedure, table or row was changed; the Owner's authorization record is still exactly
**RX 5 / TX 3 / permitted 8**.

**4 — Acceptance and regression tests.** Every count below was re-measured in the final sweep
(`%TEMP%/task14_1_final_sweep.log`, one serial instance, finished **2026-11-18 08:08 Thailand**, 44 verdicts →
**39 PASS / 3 FAIL / 2 SKIPPED**):
14.8 **98 checks PASS** (sections A–H; G = BUG-1, H = BUG-2), 14.1 **72 PASS**, 14.2 **117 PASS**, 14.3/4 **105
PASS**, increment-11 **78**, increment-12 **119**, increment-13 **142**, increment-21 rehearsal **78**, the TX
collision proof **90 PASS / 0 FAIL**, 14.7 **252 PASS**. The three FAILs are DW-016's historical corpus guards
(`inc22` scratch dry-run, `inc24` scratch dry-run, `inc24` validation) — dormant / RX-4-TX-2 records that refuse to
re-pin against the now-armed tree; no expectation was relaxed. The two SKIPPED are
`run_increment22_mutation_controls.sh`, never run at the Owner's standing instruction, and the sweep's own
recursion guard. One instrument fault is disclosed rather than smoothed: two instances of this runner were
overlapped for a few minutes tonight and both wrote the same `${TEMP}/task14_1_final_sweep.log` and the same
`${TEMP}/tx_collision_proof.exe`, which turned `run_tx_collision_proof.sh` red at **exit 127** (it could not exec a
file the other instance had just replaced) and inflated that transcript to 69 `RESULT` lines for 44 runners. The
08:08 instance above is the only serial one and is the record; the collision-proof runner is green in it, and the
defect was in the instrument, not in the code it tests.

**4b — Level 5 (Server Startup) is now measured, and it was measured by the Owner, not here.** Both binaries of
this round have been booted against R187237 and both produced register rows post-build — **7,205 rows / 47
connections**, newest frame 2026-11-18T00:04:17.049Z (07:04:17 Thailand):

* the **03:29** build, connection `34e75466-000001`, 199 rows, 04:20:56→04:26:58: `C->S 271 → 890 map=yes`,
  `S->C 1815 → 522 map=yes` (three stores, each answered `result 0`, and the list afterwards 38 → 62 → 86 → 110 B),
  `TX 676 → 1685`, `TX 737 → 221`, `TX 1332 → 140`, `C->S 118 → 1956`, `S->C 716 → 1408` — and, in the same session,
  `S->C raw 993 map=no` at 04:20:56.343, which is BUG-1's routing half reproduced on a shipped binary;
* the **06:47** build, connection `676cbb79-000001`, 188 rows, 07:01:44→07:04:17: `S->C 2040 → 993 map=yes`
  (**6** frames against **6** `C->S 869 → 988` requests, and `raw 993 map=no` at **0** frames after the build versus
  13,222 before), `S->C 716 → 1408 map=yes` **16,301** times in 142 s with **0** unanswered, `TX 737 → 221`,
  `TX 1332 → 140`, `C->S 118 → 1956`; `TX 676 → 1685` and `RX 1648 → 351` have **0** post-build rows because no cube
  was opened and no trade request was sent on that binary.

What is still **not** claimed is Level 6: no store, no in-room equip and none of the Owner's six `PASS` screens has
been re-checked by anyone but the Owner, and the 16,301-loop consequence is **DW-027**, an Owner decision, not a fix
this increment made.

**5 — Release build.** `MSBuild TR_SERVER.sln -t:Rebuild -p:Configuration=Release` at **2026-11-18 06:47
Thailand** (transcript `%TEMP%/build_148b.log`, 30,674 B): **0 `: error`**, **123 `: warning`** — all pre-existing
categories, nothing silenced. `bin/settings.ini` was not written: 2,654 B, still 2026-11-14 22:26:56, md5
`be50525094aa0923ebce33d1772905e8` before and after. No `AgentServer.exe` / `RoomServer.exe` process existed when
it ran and **none is running now**. These 06:47 binaries were booted **by the Owner** at 07:00:10 Thailand
(connection `676cbb79-000001`, §8 holds every frame that session left); the *previous* build of this round —
2026-11-18 03:29, carrying four of the five demands — was booted by the Owner at 04:19:52, and its frames are the
boot evidence cited in item 1. **This increment started neither.**

**6 — Resolver gate probe.** `tools/post_build_gate_probe.ps1`, re-run against the 06:47 binaries (exit 0): the
authorized set is still `ApprovedRxEntries = 5` / `ApprovedTxEntries = 3` and the manifest 735 rows; the broad walk
compiles to `RxEntries = 470` / `TxEntries = 471`, `ExcludedRx = 164` / `ExcludedTx = 162`; **`approved RX displaced
by broad = 0`**, **`approved TX displaced by broad = 0`**; across all 754 distinct enum values **identity
violations = 0 RX / 0 TX**. The new part of this round: every demanded pair is read back out of the compiled
resolver rather than asserted from source — **`demands resolving as shipped = RX 4/4 / TX 11/11`**, including
`Tx.Resolve(993) = 2040`, `Tx.Resolve(676) = 1685`, `Tx.Resolve(221) = 737`, `Tx.Resolve(140) = 1332`,
`Rx.Resolve(1648) = 351`. The equip pair is not a demand (the manifest keeps it on its own) so it is read by the
suite instead: `Rx.Resolve(118) = 1956` and `Tx.Resolve(1408) = 716`, both `applied=True` (14.8 **H08**/**H09**).
`EnableBroadSystemMappings` compiled default is still `False` (the ini selects it at runtime).

**7 — Database blockers (all proposals, none executed).** The database stayed READ-ONLY: no INSERT/UPDATE/DELETE,
no DDL, no mutating procedure executed, nothing connected from any tool — the schema dump and the logs were read
as text only.
- **DW-025** — `usp_itemcube_accept` is not atomic: delete at 38412, `SIGNAL 'Invalid count'` at 38419–38423, and
  the delete's own final `COMMIT` at 21880 makes it permanent. Proposed fix (wrap the accept in one transaction, or
  validate the count before the delete) with impact (removes the loss route at its root; the shipped handler guard
  already blocks the same route for stacked items, but no observed store was stacked — the Owner's four attempts all
  carried count 1 and all answered OK, so this procedure defect is **not** the cause of the reported disappearance)
  and rollback (recreate the procedure from the retained starter SQL). **Awaiting Owner approval.**
- **DW-012 / C1** — `usp_item_On` refuses 58018 with `item on failed - invalid itemnum!!` (**16,385** such lines
  across the retained Error logs — 84 from the Owner's earlier sessions and 16,301 from the 07:01 loop, i.e. **one
  line per refused request**) because no row exists for that item on that account. That is a data-provenance
  question, not a code one; no row was created or guessed.
- **DW-007 / DB-1** — unequip persistence across the procedures' own writes stays open for the same reason.
- **DW-022** — Random Trade with the Server is Database-related work, separated out of this checkpoint by the
  Owner's PART 2. Player-to-player trade does not exist in this product and nothing was built for it.
- **DW-013 / CAPTURE-1** — capture bodies are still capped at 256 bytes, so a body-level claim about a stored row
  cannot be made from the dump alone; every body fact above is cited to the starter SQL instead.

**8 — Known remaining issues.** (a) Evidence level per route, read back from the Owner's two boots rather than asserted (§8 holds the frames). **03:29 build**, connection `34e75466-000001`: `S->C 1685` (cube-open), `S->C 737` (bookmark) and `S->C 1332` (experience) each **1 register row / 1 connection `map=yes`**, the equip answer `S->C 716` live on **6** connections, and the cube-store chain `C->S 271 → 890` / `S->C 1815 → 522` on **4 dump frames each way, all `map=yes`**. **06:47 build**, connection `676cbb79-000001`: the fifth demand `TX 993 → 2040` live — **1 register row / 1 connection, 6 dump frames, `map=yes`, 110-byte list** — and the equip answer on **7** connections. `RX 1648 → 351` still has **0** rows, because no player-to-player trade exists to send it (PART 2). None of them has a Level 6 verdict, which is the Owner's alone. (b) The in-room half of the equip-refusal path is still silent on purpose: 0 rows in the corpus show this client
taking an `ITEM_ONOFF_ACK` inside a Room, and inventing that packet would be an unauthorized rule — **DW-026**.
(c) `DW-024`: the payment-page answer arrives on the notice wire; demanding its own wire evicts a live
`NOTICE_MSG_ACK` route, so it is Shop's decision at step 4, not fixed here. (d) F4 (use-item extended form) and
F8 (durability `C->S 166`) stay refused on measured absence of a route. (e) F1's header-shape questions H2/H3 stay
open — no width was invented. (f) The three DW-016 historical guards stay red, disclosed. (g) Shu stays DEFERRED
and untouched; Shu Survey/Exploration stays PERMANENTLY EXCLUDED. (h) **DW-027**: a truthfully answered equip refusal
puts this client in an unbounded retry loop — 16,301 requests for item 58018 in 142 s in the Owner's own session,
against **7** requests for that same item when the identical refusal was silent. Nothing was throttled or swallowed,
because that would be an invented equip rule; it is registered as a decision for the Owner (§8 carries the
measurement and the three options).

**9 — How to test on R187237.** One session, in this order, reporting each item separately:
1. **Cube → Store a single item** (count 1). Expected: it leaves the cube and appears in the warehouse/Storage
   list. The list route itself is now live-proved (`S->C 2040`, `map=yes`, 4 rows, in your 07:01 session); what has
   not been exercised on this binary is a **store**, so this step closes the last gap in BUG-1.
2. **Cube → Store a stacked item** (count ≥ 2). Expected: an error answer, and **the item still in the cube** —
   this is the preventive guard. No stacked store was ever observed in the corpus, so the vanishing it prevents is a
   source-proved route in `usp_itemcube_accept`, not something the Owner has reported seeing.
3. **Cube → Receive** one item. Expected: unchanged, still into the bag (the Owner's `PASS` must survive).
4. **Open and close the warehouse gift tab.** Already answered by your 07:01 session — `Data is Null` went to **0**
   and the tab returned a real row ("Piero", memo "0") — so this step only needs a word from you about what the tab
   *shows*, which no server frame can tell me.
5. **Equip / unequip** a costume on the character that showed the problem, twice in a row, then re-log. Expected:
   every press gets an answer (before, a refusal looked exactly like a lost packet) and the avatar reflects the
   state. Report 58018 separately — if the account holds no such item the refusal is correct and its fix is data.
   **And please pick one owned costume for this step**: your 07:01 session showed that a refusal which *is* answered
   makes this client ask again forever (16,301 times in 142 s — **DW-027**), so an owned item is the only way to get
   the success path its Level 6 verdict without sitting in that loop.
6. **Regression, do not skip**: bag list, per-item detail, avatar appearance, costume bookmark, experience/level
   panel, cube-open panel, item cube Receive. These six passed for the Owner and were not re-routed; if any of them
   changed, that is a `BUG` against item 5 of PART 5.
7. Send `PASS` / `BUG` / `WAIT` / `SKIP`, **plus a DW-027 decision**: accept the loop while the 58018 row is missing,
   authorize a repeat-suppression rule as its own increment, or close it by testing with an owned item.
   A non-response is not read as `PASS`.

**10 — The binary to test.** `D:\TRTH_SERVER_20261028-main\bin\AgentServer.exe`, **1,681,408 bytes, written
2026-11-18 06:47:11 Thailand**, with `bin\RoomServer.exe` 764,928 bytes @ 06:47:14 and the current untouched
`bin\settings.ini` (2,654 B @ 2026-11-14 22:26:56). Do not use the 03:29 build — it lacks the fifth demand and all
four source repairs. One server instance, one client version (R187237).

**Fixed / not fixed / offline-only / pending you.** Fixed in source and compiled: the storage-list route (the
confirmed cause of BUG-1, proved by the Owner's own frames), the swallowed first equip request, the silent equip
refusal, the gift-list NULL reader; added preventively: the stacked-store guard in `CubeHandle`. Not
fixed: `usp_itemcube_accept`'s atomicity (DW-025, proposal), 58018's missing row (DW-012), unequip persistence
(DW-007), the in-room equip refusal (DW-026), the unbounded equip retry (**DW-027**, a decision), DW-024, F4, F8,
H2/H3. Offline-only: the suites and the probe, which is a compiled resolver read. Live in your own frames since:
the storage-list route, the gift-list reader, the 1:1 equip answer. Pending the Owner: the six screens in item 9
and a verdict on DW-027.
**Then this increment stops here.** Roadmap step 4 (Shop, with DW-008, DW-009, DW-024) stays queued until `PASS`
or an explicit `SKIP`.

---

## 8. The Owner's boot of the checkpoint binary, measured 2026-11-18 07:01–07:04

The Owner started the 06:47 build at 07:00:10 and played one session on connection `676cbb79-000001`
(188 register rows, 07:01:44.428 → 07:04:17.049 Thailand), then started a second instance at 07:05:20 which
recorded no traffic. `tasklist` now shows no `AgentServer.exe` / `RoomServer.exe`. This section records what that
session measured, because it settles two of the four claims above with runtime frames and opens one new defect
that only a live session could show.

| what was claimed | what the Owner's own frames show | level |
| --- | --- | --- |
| `TX 993 → 2040` re-routes the storage list | `C->S 869 → 988` at 07:01:54.437 answered at 07:01:54.449 by **`S->C 2040`, logical 993, `map=yes`, 110 bytes** — 4 stored rows — repeated over **6** request/answer pairs and 5 distinct request shapes; the same content had left on `S->C 993, map=no` in every earlier session | **5, live** |
| BUG-1 was a rendering fault, not a loss | the three items the Owner stored at 04:22–04:26 are **still in storage**: the list length walked 38 → 62 → 86 → **110** bytes (1 → 2 → 3 → 4 rows) as each store was answered `result 0`, and the 06:47 session opened on the same **110-byte / 4-row** list. Nothing was ever destroyed; it was invisible | **5, live** |
| the gift-list NULL reader is repaired | `usp_storage_getGiftList error: Data is Null` went **9,262 → 0** between the two boots, and the gift page now returns a **48-byte row with the sender nickname and memo present** (`50-69-65-72-6F` = "Piero", `30` = "0") instead of the 14-byte empty answer it threw. The 13,115-request polling storm that those empties caused is gone: 6 list requests, 6 answers, in the whole session | **5, live** |
| every equip request gets an answer | **16,301 `C->S 118 → 1956` requests, 16,301 `S->C 1408 → 716` answers, `map=yes`, 0 unanswered**, about one pair every 9 ms with each sampled pair answered in 5-25 ms, all for item **58018** and all refused by `usp_item_On` (`item on failed - invalid itemnum!!`, 16,301 lines in the same log). The silence is provably dead | **5, live** |
| cube Store end to end after the guard | **not retested**: 0 frames of `C->S 271` in this session, so the guard's own refusal path is still compile-proved only | 4 |

**DW-027, the new defect, found by this boot and by nothing else.** An equip refusal that is *answered truthfully*
puts the client into an unbounded retry loop: 16,301 identical requests in 142 s, each costing a stored-procedure
call and an error-log line. The A/B is exact and it is the same item, **58018** (`A2-E2-00-00`, and in the 06:47
session all 16,301 bodies carry that number). With silence (03:29 binary, 04:20:56.876 → 04:20:56.987) the client
sent **7** requests for it — sequence bytes 04, 08, 10, 20, 40, 80, 01 — and stopped; with the truthful refusal
(06:47 binary) it sent **16,301** and did not stop until the Owner killed the server. The answer is not wrong — it
carries the state the item is really in, and the eighth request of that same 04:20 session, item **61231** at
04:23:18.087 (`2F-EF-00-00`), got the success frame at 04:23:18.101 (`… itemnum=61231 … on=01`) from the same
serializer, which proves an equip the procedure accepts still travels correctly. The refusal is also correct: the account holds no row for 58018
(DW-012 / C1), so the only thing that ends the loop with the current data is an item the account really owns.
Nothing was changed in response, because the two available responses are both forbidden by the Owner's standing
rules: answering `on=1` to a refusal would be the fake success PART 3 bans, and throttling or swallowing the retry
would be an invented equip rule with no evidence and a fail-closed weakening of the route 14.8-B just opened.
**DW-027 is therefore a decision, not a defect left unfixed**: (i) confirm the loop is acceptable while the real
fix (the missing item row, DW-012) is pending, or (ii) authorize a repeat-suppression rule as its own increment
with its own evidence, or (iii) re-test equip with an owned item so the success path gets its Level 6 verdict.

**Register after this boot: 7,205 rows / 47 connections, newest 2026-11-18T00:04:17.049Z.** Both
live-findings censuses were re-rendered from the shipped generators against that register —
`Task14_live_findings_census_post_task14_8.tsv` and `Task14_2_shop_wire_census_post_task14_8.tsv` — and the
14.2 suite's zero-claim guard on `993→2040` fired exactly as designed ("the silence has ended, re-argue the
demand"); the re-argument is the first row of the table above, and it strengthens the demand rather than relaxing
the check. 14.8 **98/98 PASS**, 14.1, 14.2, 14.3/4 and 14.7 all exit 0 against the grown register.
