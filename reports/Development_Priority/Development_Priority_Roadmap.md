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
| 1 | Protocol / RX-TX / Dispatcher / Login / Lobby | **LIVE-TESTED, FORMAL CHECKPOINT NEVER RECORDED** — not reopened | The Owner's own sessions passed Login → Character → Lobby and went on to test bag, shop, farm, check-in and Shu screens; 45 register connections, the armed `RX 5 / TX 3` authorized set and the `470 RX / 471 TX` broad walk are the transport that made those tests possible | — |
| 2 | **Inventory / Item / Equipment / Avatar** | **SYSTEM CHECKPOINT DELIVERED 2026-11-18 — awaiting the Owner's `PASS` / `BUG` / `WAIT` / `SKIP`** | Task 14.8 added the last four measured routes (cube answer, costume-bookmark answer, experience answer, trade request), so the shipped broad table now carries 4 RX / 10 TX literal demands. Of the eleven scoped functions: four route and are live-observed (F1, F2, F3, F5), three are routed by this increment and have **0** observations (F7, F9, F10), F6 has no server-side request to route at all, and three are refused on evidence (F4, F8, F11). Nothing here is claimed as client-verified | DW-007, DW-012, DW-019…DW-023 |
| 3 | Shu | **DEFERRED by Owner decision 2026-11-18** — usable parts preserved | Routing is Runtime-Observed on 9 connections in both directions; inner 22/23 unnameable; 37 of 49 captured Shu requests unanswered within 1 s; DB P1–P10 NOT EXECUTED; the 22:54 binaries have never been booted | DW-001…DW-006, DW-018 |
| 4 | Shop | **NEXT AFTER THE ACTIVE SYSTEM**, issue #DW-009 carried in | Purchase enforcement is observed live (77 paired request/ACK exchanges, 63 with no failure code, 9 refused reason 37, 5 reason 4) and the Owner reports Shop works overall **but sometimes a purchase gets no apparent response**. 14.8's sweep also found an unreported defect in this system's scope: the payment-page answer arrives on the notice wire (DW-024) | DW-008, DW-009, DW-024 |
| 5 | Farm / Public Park | **BLOCKED — measured refusal** | Adopting the farm request's number would evict pairs that translate today (34 of 44 connections); the client's two park numbers have no server-side counterpart at all | DW-010 |
| 6 | Hot Time | **NOT STARTED** | No source investigation performed for this system yet | DW-017 |
| 7 | Events | **NOT STARTED — deferred behind the reordering** | Task 14.5 remains gated; the client's mission/quest/emblem requests are visible untranslated in the register | DW-014 |
| 8 | Quest / Mission / Guild / Friend / Emblem | NOT STARTED | e.g. `C->S 1886 QUEST/Mission list`, `862 FAMILY_GET_FAMILY_INFO_REQ`, `1560 EMBLEM_USER_INFO_LIST_REQ` all arrive with `map=no` | — |
| 9 | Room / Matchmaking / Competition | NOT STARTED | Room opcode alignment was audited in Task 12/13; gameplay paths are untested | — |
| 10 | Gameplay / Result / Reward / Persistence | PARTIAL / NOT CHECKPOINTED | Check-in rewards answered on wire 1731 (12 connections) but reward schedule correctness is Owner data | DW-011 |
| 11 | Full Integration / Regression / Release Verification | ONGOING | `tools/run_task14_1_sweep.sh` 44 verdicts, one serial instance: 39 PASS / 3 FAIL (DW-016's historical corpus guards, explained not silenced) / 2 SKIPPED (the owner-excluded inc22 mutation controls, and the sweep's own recursion guard); Release 2026-11-18 03:29, 0 errors / 123 warnings, not booted | DW-015, DW-016 |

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
| F3 | Equip / unequip (item On/Off) | `eServer_ITEM_ONOFF_*` | Reply routing repaired in 14.6; C1 failures and DB-1 persistence open | Unchanged: `C->S 118→1956` mapped on 18 connections, `TX 1408→716` mapped on 5. `usp_item_On` failures (C1) and the unequip table scope (DB-1 / DW-007) stay open |
| F4 | Use item (consumable) | `ItemHandle` use path | Traced for Shu DB only; inventory-side behavior not measured | Still not routed by this increment: the extended form (`eServer_USE_ITEM_EX_REQ/ACK` 1663/738) names no opcode here and was never observed (0 rows), so nothing was demanded — DW-021 |
| F5 | Avatar / appearance load (`GET_AVATAR_REQ/ACK`) | `RX 1800→1203`, `TX 1555→71` | In the Owner's authorized set, translating on every connection | Untouched — the Owner's authorized 5 RX / 3 TX record is still exactly 5 RX / 3 TX |
| F6 | Item move / sort / expand slot | not yet enumerated | Unknown — this increment measures it | **Measured absence**: no move/sort/expand/position request exists in the manifest for this domain and none was ever observed on the wire, so there is no route to repair and no packet to invent |
| F7 | Drop / pickup / trade | not yet enumerated | Unknown — this increment measures it | Trade is now routed: `RX 1648→351` puts `EXCHANGE_SYSTEM_EXCHANGE_REQ` in front of `ClientConnection.cs:1167` (7 previous connections misdispatched it as `STORAGE_GIFT_ITEM_ACK`), its reply pair `TX 526→1702` was already kept, and `GET_USE_INFO` (740→1422 / 416) translated before this increment. Completion effects are unverified — DW-022 |
| F8 | Durability / repair | `repairType` unknown | DW-012 BLOCKED, no invented type | Confirmed and re-measured: `C->S 166` is live on 35 connections and has **no** manifest row, no `eServer` opcode and no handler, so it stays refused — DW-020 |
| F9 | Cube (item cube) open / info / accept | `eServer_ITEMCUBE_*` | not previously in scope | Cube info already translated both ways before this increment (`C->S 1253→610` map=yes, `TX 443→414` map=yes — 1 observation each). Cube open request already translated (`C->S 958→1470`, map=yes), and its answer is the pair this increment repairs: the one measured cube-open answer left on wire 676, which this client names `eServer_RESET_NOTIFY`, and `TX 676→1685` moves it to the client's own cube-open wire. `ACCEPT` (`271`/`1815`, both directions) has **0** observations — the request never reached its handler, so nothing is claimed about it |
| F10 | Costume bookmark and XP panel answers | `eServer_FASHION_COORDI_KING_BOOKMARK_*`, `eServer_GET_EXP_*` | not previously in scope | Repaired by `TX 221→737` and `TX 140→1332`; both answers had been leaving untranslated on wires this client names as `eRoom_ASSAULT_MODE_EAT_ITEM_ACK` and `eServer_TALESKNIGHT_REINFORCE_UNIT_ACK` (35 connections each) |
| F11 | Warehouse / storage list | `eServer_STORAGE_ITEM_LIST_ACK` | not previously in scope | **Refused on measurement**: the client's own wire is 2040, but demanding `TX 993→2040` evicts `TX 200→993`, which has 1 live mapped observation. Owner decision — DW-019 |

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
displaces named in the source: `RX 1648 → 351` ([BroadTestMappingSet.cs:115](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L115)),
`TX 676 → 1685` ([:212](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L212)),
`TX 221 → 737` ([:229](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L229)),
`TX 140 → 1332` ([:245](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs#L245)).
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
