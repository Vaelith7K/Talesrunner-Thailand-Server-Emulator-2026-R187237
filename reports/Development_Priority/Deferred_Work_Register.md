# Deferred Work Register

Permanent tracking register for every system and feature that has been **postponed, skipped, blocked, or
permanently excluded** by an Owner decision. Opened 2026-11-18 by the Owner's *Development Priority
Reorganization* decision, which authorized skipping the Shu development checkpoint and proceeding to the next
eligible system.

Rules of this register:

- Entries are **never deleted**. Superseded decisions stay visible with their date, and a new row (or a
  `RESOLVED` note on the existing row) records the change.
- Deferred work is **never** classified `COMPLETED`. `COMPLETED` is reserved for work that finished and was
  verified inside its own defined scope.
- Status categories are exactly: `DEFERRED`, `SKIPPED`, `PERMANENTLY EXCLUDED`, `BLOCKED`, `COMPLETED`.
- Any new Owner authorization to defer or skip updates this file in the same increment it is granted.

---

## 1. Register

| ID | System | Deferred Feature / Task | Reason | Status | Impact / Risk | Dependencies | Resume Condition |
|---|---|---|---|---|---|---|---|
| DW-001 | Shu | Further Shu development and optional integrations | Owner: current Shu Gameplay and Wardrobe are usable; prioritize essential systems | `DEFERRED` | Shu stays at its current usable state; the un-closed criteria below remain open and are not reported as done | Owner decision 2026-11-18 | Owner re-authorizes Shu work, or an essential dependency of the active system is proven (then stop and ask) |
| DW-002 | Shu | Egg consumption / immediate inventory refresh | Owner: known issue, postpone until essential systems work through Client | `DEFERRED` | The egg row persists in inventory after hatching until refresh; cosmetic-to-moderate for the player, not a blocker for other systems | Shu hatch path, `Task14_7_Shu_Database_Proposal.md` P-rows | Owner re-authorizes Shu fixes after essential systems pass Client |
| DW-003 | Shu | Survey / Exploration | Owner intends to keep this system disabled and does not want it modified | `PERMANENTLY EXCLUDED` | Any edit to Survey/Exploration handlers, serializers, opcodes, DB procedures or configuration is prohibited, including "harmless" refactors | none | **None. Do not reopen under any circumstances.** |
| DW-004 | Shu | Inner protocol 22 and 23 (24 frames / 4 connections, 13 frames / 3 connections) | Named in no retained body, neither opcode CSV, nor any shipped serializer; inventing a handler or packet is forbidden | `BLOCKED` | The client waits and receives nothing on those two inner numbers; the `default:` arm now logs them instead of dropping them silently | `SHU-INNER-22-23`: one reference-client capture or the client's own `eShuProtocol` enum | Owner supplies a reference capture or the legacy enum definition |
| DW-005 | Shu | Database defects P1–P10 (`buyItem` ignoring `usp_subtractByType`'s insufficient-funds return before `giveItem`, non-branch `useItem` consumption, unclosed early-exit transactions, invisible `deleteItem` failure, nested START/COMMIT) | Owner has not approved any database change; the task makes a write-scope change an approval item | `BLOCKED` | Criterion 11 ("no fake data/success") is not satisfied globally; money/item mutation paths can commit partial effects | `Task14_7_Shu_Database_Proposal.md` (NOT EXECUTED) + Owner Approval | Owner approval of the proposal, migration order and rollback |
| DW-006 | Shu | Live Client verification of the 2026-11-17 22:54:26 binaries (1,680,896 B) | Booting is an Owner action; `tasklist` shows no server process, so no runtime fact is claimed for this build | `BLOCKED` | The `default:`-arm repair and every data-truth change are Source + Offline only | Owner's first boot | Owner boots and reports the visible result |
| DW-007 | Wardrobe / Avatar | Unequip persistence: the stored text writes `tblAvatarUser` while inventory reads `tblAvatarUser` **and** `tblAvatarUserCharacter` | Write/read scope mismatch is confirmed in source; the owning table is a database decision | `BLOCKED` | Reply routing works; persistence of an unequipped state is unproven | `DB-1` evidence-backed DB proposal + Owner Approval | Owner approval of the table-scope change |
| DW-008 | Shop | Monthly purchase-limit rows and the buy-counter record layout (`SHOP-LIMIT-1`, `SHOP-LIMIT-2`) | Enforcement and refusals are observed live, but deployed limit rows and the wire-1681 record layout are not in any retained evidence; no format was invented | `BLOCKED` | Cannot state whether the monthly limit is correct in production, nor what the counter panel should display | current-dated production limit data + a capture with surviving bodies | Owner supplies the limit data / `CAPTURE-1` bodies survive a session |
| DW-009 | Shop | Intermittent "purchase request gets no apparent response; leaving and returning fixes it" (Owner-reported 2026-11-18) | New Owner-reported bug; must be investigated when Shop becomes the active system, not assumed to be server lag | `DEFERRED` | A player may believe a purchase failed when it may have committed — the *worst* case in this register, so it is carried explicitly to the Shop checkpoint | Purchase request/response lifecycle trace, pending-state cleanup, routing | Shop becomes the active system (roadmap step 4) |
| DW-010 | Farm / Public Park | Farm request number adoption and the two park numbers | **Measured refusal**: taking the farm request's number would evict pairs that translate today (34 of 44 connections), and the client's two park numbers have no server-side counterpart at all | `BLOCKED` | Farm and Park remain unreachable; no fake answer was produced for them | `Task14_3_Farm_Recovery.md` blockers B-1 and B-3; a non-colliding mapping or an Owner priority call | Owner decision on which live pairs may be displaced, or new evidence |
| DW-011 | Daily Check-in | Reward configuration correctness (`ATT-1`, `ATT-2`) | The retry storm is fixed and the reply is observed on wire 1731 on 12 connections; the reward schedule itself is Owner-supplied data | `BLOCKED` | Claims are answered, but whether the granted rewards match the intended schedule is unverifiable without the schedule file and current-dated rows | Owner-supplied reward configuration | Owner supplies the schedule; then a live test |
| DW-012 | Equipment / Durability / Repair | Item 58018 `usp_item_On` failures and the repair ownership asymmetry | 24 measured failures temporally match item 58018 only; other toggled items have no matched failures, and repair needs a `repairType` that no evidence names | `BLOCKED` | A class of equipment may report unusable; fixing it by guessing a repair type would be a fabricated protocol behavior | per-item table provenance (`DB-1` family) or a capture that carries it | Evidence of the failing item's provenance, or Owner approval of a DB change |
| DW-013 | Instrumentation | `CAPTURE-1` (task #201): make packet bodies survive a session via a per-(direction, opcode) row budget | Rotation currently retains bodies for only **10 of 44** connections (25,402 frames), which is why several questions above are answerable only with Owner data | `DEFERRED` | Every body-dependent question stays UNKNOWN until this exists; it is the single change that can retire `BODY-1` | capture instrument change + regression | Owner authorizes an instrument change and one boot cycle |
| DW-014 | Task 14.5 — Events | The whole Events priority | Gated by the Task 14 header on all prerequisites being "resolved **and tested**"; additionally the Owner has re-ordered the roadmap so Events is roadmap step 7 | `DEFERRED` | Events remains NOT STARTED; no Events opcode, packet or mock was activated | Roadmap steps 2–6, and the register entries above | Owner checkpoint PASS on the preceding systems |
| DW-015 | Regression | `run_increment22_mutation_controls.sh` | Owner standing prohibition: never run it in a sweep | `SKIPPED` | Reported `SKIPPED`, never `PASS`; the other mutation controls still run | none | Owner lifts the prohibition |
| DW-016 | Regression | Three historical guard runners (`inc22` scratch dry-run, `inc24` scratch dry-run, `inc24` validation) | They refuse to re-pin dormant/pre-activation records against the now-armed tree; relaxing them to green is forbidden | `SKIPPED` | The sweep verdict is 38 PASS / 3 FAIL / 2 SKIPPED with the three reds explained, not silenced | an explicit Owner decision to retire the historical records | Owner authorizes retiring or re-scopeing those records |
| DW-017 | Hot Time | Entire system | Roadmap step 6, not reached yet under the new priority order | `DEFERRED` | Untouched; no source investigation or implementation has been performed | Roadmap steps 2–5 | Becomes the active system after the Inventory and Shop checkpoints |
| DW-018 | Shu | Multiplayer/room synchronization and Save/Load of Shu state across real reconnects | Criteria 8 and 9 are `SOURCE-ONLY`; a reconnect or room round trip has never been observed for Shu | `BLOCKED` | Cache repairs are untested against a real second connection | Owner live session with two characters | Owner live test after essential systems pass |
| DW-019 | Inventory / Warehouse | Storage item list still answers on a foreign wire (`TX 993 → 2040` NOT demanded) | **Measured refusal**: wire 993 carries 35 untranslated storage-list rows **and** 1 row that `TX 200 → 993` translated for `eServer_FREE_PASS_INSPIRE_NOTIFY`; demanding the client's own 2040 evicts that pair, which would move a notify onto wire 200 where the client reads `eRoom_DELETE_DROPED_ITEM_FOR_MAP_GENERATE_ACK` | `BLOCKED` | The warehouse panel's list keeps arriving on a number this client names as another system's packet; every other storage path is unaffected | Owner decision on which live pair may be displaced (`Task14ItemAnswerAcceptance.cs` E01–E04 measures it) | Owner authorizes the eviction, or a capture shows the free-pass notify is not needed by this client |
| DW-020 | Inventory / Durability | Durability (`DUCTILITY`) info request `C->S 166`, observed on 35 connections | The agent has **no** such opcode: 166 is not a manifest row, no `eServer` enum value names it, and no handler or serializer exists; only `eRoomAgentProtocol` carries `DUCTILITY_*` inner numbers | `BLOCKED` | The client waits on a packet this server cannot answer; inventing one is forbidden by Task 14 §4 | the legacy `DUCTILITY` request/reply definition (reference capture or unpacked enum) | Owner supplies the definition or authorizes implementing the durability system as its own scope |
| DW-021 | Inventory / Item use | `eServer_STORAGE_USER_INFO_REQ/ACK` (1259 / 1546) and `eServer_USE_ITEM_EX_REQ/ACK` (1663 / 738) | Both number pairs name no `eServer` opcode in this source and neither has ever been observed on the wire (0 rows each direction in the retained register) | `BLOCKED` | Nothing was routed, because there is nothing to route; a claim about these paths would be unsupported | a capture that actually carries them | New evidence arrives in the register |
| DW-022 | Inventory / Trade | Trade window completion, item mutation and currency effects | The request is now routed (`RX 1648 → 351`, `ClientConnection.cs:1167`) and reaches `ExchangeHandle.Handle_ExchangeItem`, but that handler writes through `usp_exchangeSystem_Exchange` / `...Ex` and the database remains READ-ONLY for this work; no trade has been executed here | `BLOCKED` | A player can open the trade window and get an answer, but whether items and currency move correctly is unproven | `DB-1` family proposals + Owner live test with two characters | Owner runs a two-character trade live and reports, and approves any DB-side finding separately |
| DW-023 | Inventory | Live Client verification of the four 14.8 routes (cube open, costume bookmark, XP panel, trade window) | The Release rebuild **now exists** — `MSBuild TR_SERVER.sln -t:Rebuild -p:Configuration=Release` at 2026-11-18 03:29 (transcript `%TEMP%/build_148.log`) produced `bin/AgentServer.exe` 1,680,896 B with **0 `: error` lines** and the same 123 pre-existing warnings, and no server process held the file — but booting is the Owner's action, so the four routes are compile-verified only | `BLOCKED` | The routed answers are proven at the resolver boundary, not on a client screen; `bin/settings.ini` was not touched by the build (2,654 B, still 2026-11-14 22:26) | Owner boots the 03:29 binaries | Owner boots and reports the four panels |
| DW-024 | Shop / Payment page | `eServer_STAT_SYSTEM_PAY_PAGE_RESULT_ACK` leaves as logical 256, which this client names `eServer_NOTICE_MSG_ACK`, instead of on its own wire 794 | **Measured refusal** found by this increment's regression sweep: the register's newest session (2026-11-17T19:52:58.317Z, `map=no`, 1 row / 1 connection) records the pass-through, the manifest declares the pair at (794, 256) and the CSV puts the answer on 794, but demanding `TX 256 → 794` evicts `TX 1035 → 256` (`eServer_NOTICE_MSG_ACK`), which answers **live** with `map=yes` on 2 rows / 2 connections — so the eviction is not free and nothing was shipped | `BLOCKED` | A payment-page result can be delivered under the number the client uses for notice messages; the notice route is untouched, which is why this is an Owner priority call and not a repair | `PAYPAGE-1`; the walk cost is re-measured by `tools/run_task14_8_acceptance.sh` step 0b and pinned structurally by `increment8_regression.js` case 12 | Shop becomes the active system (roadmap step 4) and the Owner decides whether the notice route may be displaced |

---

## 2. Status summary

| Status | Count | IDs |
|---|---|---|
| `DEFERRED` | 6 | DW-001, DW-002, DW-009, DW-013, DW-014, DW-017 |
| `SKIPPED` | 2 | DW-015, DW-016 |
| `PERMANENTLY EXCLUDED` | 1 | DW-003 |
| `BLOCKED` | 15 | DW-004, DW-005, DW-006, DW-007, DW-008, DW-010, DW-011, DW-012, DW-018, DW-019, DW-020, DW-021, DW-022, DW-023, DW-024 |
| `COMPLETED` | 0 | — none in this register; completed work belongs in the system reports, not here |
| **Total rows** | **24** | |

`DEFERRED` = 6, `SKIPPED` = 2, `PERMANENTLY EXCLUDED` = 1, `BLOCKED` = 15, `COMPLETED` = 0.

DW-019 through DW-024 were opened by Task 14.8 (Inventory / Item / Equipment / Avatar). Four of them are
refusals that were measured rather than assumed: the warehouse list route costs a notify pair that has a live
observation, the durability request has no server-side opcode at all, two named pairs exist in no manifest
and on no wire, and the pay-page answer's own wire is occupied by a notice route that is live today — that
last one is Shop's, not this system's, and is carried here because this increment's regression sweep is what
found it. DW-022 and DW-023 are the honest boundary of the increment: the four routes are compile-proven at
the resolver boundary, the Release binary that carries them now exists, and nothing about a client screen has
been observed for them yet.

---

## 3. What is explicitly preserved, not deferred

The Owner's instruction is that Shu is **not deleted** and its current usable functionality must be preserved.
The following already-shipped Shu behavior stays exactly as it is and must not be reverted, disabled or
"cleaned up" by unrelated work:

- Transport routing `RX 1979→850` and `TX 850→1979` (Runtime-Observed on 9 connections in both directions,
  2026-11-16T09:47:16Z → 19:43:04Z) and the Channel Info re-anchor to its native `1811→1811`.
- Shu Login List / status rendering, name display through the CP874 writer, MP clamp, and the fake-selection and
  success-stub removals recorded in `Task14_Shu_System_Recovery.md` §15.3.
- The `default:` arm at `AgentServer/AgentServer.Network.Connection/ClientConnection.cs:1051-1053`, which logs an
  unknown inner number and constructs no reply.
- The Shu acceptance suite `tools/run_task14_7_acceptance.js` / `.sh` (252 stage checks, exit 0) and its place in
  `tools/run_task14_1_sweep.sh`.

**Standing guard for other developers:** do not touch Shu source files during unrelated development unless an
essential dependency is proven. If such a dependency is found, **stop and request Owner approval** before editing.
