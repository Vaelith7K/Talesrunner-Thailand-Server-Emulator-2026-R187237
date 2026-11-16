# Task 14 — Live Findings Stabilization

**Written:** 2026-11-15 22:25 Thailand (15:25 UTC), inside the owner window 21:00–07:00; **revised 2026-11-16
00:03 Thailand** — the corpus numbers were re-measured and §1 items 5 and 6 were rewritten after this report's
own first version of item 5 turned out to be wrong.
**Governing instruction:** a bare "§N" in this report is the 2026-11-15 document's — *TASK 14 — FULL LEGACY
SYSTEM RECOVERY*, sha256 prefix `b0f36895261f0bbb`, the instruction 14.6 executes. Citations into the 2026-11-14
document — *Legacy System Recovery & R187237 Compatibility*, sha256 prefix `ab98c45b1d6e7dc9`, the one 14.1–14.4
were written under — are labelled with its date, because the two number their sections differently (§1 item 5).
**Scope:** the four live findings the owner reported at 2026-11-15 02:28:38 Thailand (§3 of the task) — shop purchases past a monthly limit with the UI showing 0/3, unequipped gear reappearing after a Private Room round trip, some equipment unusable, newly received gear arriving with its durability already gone and repair not restoring it — plus the two preserved blockers (Farm 14.3, Check-in 14.4).
**Corpus every number below comes from:** `bin/Logs/Agent/opcodes_seen.tsv` 4,804 rows, sha256 prefix `2df5adc7b6f9`, newest row `2026-11-15T05:39:46.240Z`; `bin/Logs/Agent/protocol_dump.tsv` + `.1`–`.4` 106,196 frames, 43,029,442 bytes, average 405.2 B/frame; `database/tr_game_db_starter_20261012/tr_game_db_starter_20261012.sql` sha256 prefix `aec309aad702`, read as text only.

Two instrument facts about that corpus, both re-measured after an earlier draft of this report got them wrong:

- **The register is a first-seen table, not a traffic log.** Its `timestamp_utc` equals its `first` column on every row — a tuple is written once and never updated when it repeats — so the newest row (`2026-11-15T05:39:46.240Z`) is the last *new combination* observed, not the end of the session. The dump, which records every frame, shows the third boot's connection `c6666f68-000001` running from `05:28:33.501Z` to `07:33:48.508Z` — 2 h 5 min 15 s, i.e. **1 h 54 min past the register's last row**, with 1,107 frames after it. Every "span" in this report and in the progress document is therefore read as a tuple span unless it says it counts frames.
- **43 of the 106,196 retained frames carry `truncated=yes`, and an earlier draft of this line said none did.** All 43 are `cap_len=0` rows: 27 of the 32 `phase=prelogin` handshake frames, plus 16 `phase=login` frames whose outer number is 2, 8, 9 or 10 (4 each — `LOGIN_OK_ACK`, `NOTIFY_MY_UDP_REQ`, `NOTIFY_MY_UDP_ACK`, `I_AM_COMPLETE_FULL_CONNECTION`) written by the login path without a body. None of them is a game reply this report decodes — the other 106,153 frames each carry their full hex (`truncated=no`, and no `truncated=no` frame has an empty hex column), so every body decode in §3–§5 and in the Shu report stands.

One number-collision worth recording, because it is a trap for the next reader: the outer login numbers 2, 8, 9 and 10 are *also* `eShuProtocol` inner values, and both corpora key on the **outer** header only. A register row `S->C raw=8` is `NOTIFY_MY_UDP_ACK`; a Shu inner 8 is a row `S->C raw=850` whose body begins `52-03-08`. Checked directly: every Shu frame retained in the dump starts `52-03` (= 850 little-endian) followed by its inner byte — inner 2 on 4 frames of `pkt=30`, inner 8 on 4 of `pkt=14`, inner 3 on 1 of `pkt=42` and 1 of `pkt=238`, all with `truncated=no`. That is what makes the Shu report's inner-value counts separable from the login rows above.

The dump retains six connections, two of them large: `89811caa-000001` 45,005 frames in 6 min 53 s and `190e7c4a-000002` 44,400 in 6 min 11 s, which together are 84.2 % of the retained frames. The remaining four — `190e7c4a-000001` 4, `af0d4588-000001` 344, `af0d4588-000002` 13,885, `c6666f68-000001` 2,558 — are the sessions this increment is judged on.
**Machine-readable evidence:** [reports/Task14/evidence/Task14_live_findings_census.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_live_findings_census.tsv), re-rendered by `node tools/gen_task14_live_findings_census.js`. Rows are cited below by `kind / subject`, which is stable across re-renders; raw line numbers are not.
**Verification level reached (§11):** Source Verified + Resolver Verified + Offline Automated Test + Release Build + Server Startup (**historical captures only** — the rung-5 credit belongs to the 03:43 boots, which already carried `RX 1967→1955` and `TX 197→1731`; the pair this increment shipped, `TX 1408→716`, is in the 22:18 build and **has never been booted**, so it stands at rung 4). **Nothing in this report is Live Client Verified.** The one repair shipped here is armed in the tree and has never been run against the client; the owner performs all live tests.

---

## 1. Corrections to what this campaign published earlier

Four statements in the Task 14.1/14.2/14.4 reports are falsified by the bodies the deployed capture now
retains. They are corrected here rather than quietly dropped. Items 5 and 6 are not about the wire: they are
about which Task 14 document the campaign's "§N" pointers resolve against — and **item 6 retracts item 5 as
this report first wrote it**, one hour earlier, in the same house.

1. **"The enforcement path has never rejected a purchase."** False. It rejected three, each with `eShopFailed_REASON_NO_RENWAL_SHOP_ITEM_INVALID_COUNT` on the wire, and each within ~1 ms of a `not enough limit count` line in the Agent Error log. Census `D2-outcome / sellItemNum=40644` and `D6-errorlines / not-enough-limit-count=3`.
2. **"No shop reply demand is observed on the wire."** False for five of them. Census `A-demand-TX`: `S->C|1913->971` 4 connections, `S->C|1623->778` 4, `S->C|1937->171` 4, `S->C|1727->1335` 1, `S->C|1731->197` 3 (the 14.4 check-in answer). The earlier reading looked the register up in the wrong orientation: the register keys every row by the number that was actually on the wire, which is the raw side in both directions, so a TX demand written `logical -> raw` has to be swapped before lookup. The census generator now derives its demand rows from `BroadTestMappingSet` itself (`walk.demandRx` / `walk.demandTx`) so it cannot drift or repeat that mistake.
3. **"14.1 routing is repaired end to end."** Only the request half. The reply half was leaving on the wrong number — see §4.
4. **"85853 is account-bound and 109687 is character-bound."** Would have been wrong if published. The `character` / `position` / `kind` triple in the bag reply does not come from the owner's row at all: `usp_getCharacterAvatarItem` joins both ownership tables to `EssenAvatarItemCPKRef` and reads the labels from that static mapping (SQL:30758-30820). **The reply carries no provenance for which table a row came from.** That is a limit on what the wire can prove, and it is why §4's fix ask is a database question, not a packet question.
5. **The campaign is running under TWO Task 14 documents, so a bare "Task 14 §N" resolves only if the reader happens to have the same one on screen.** Found while writing §8, and then checked line by line against *both* files rather than against one of them:

   | document | delivered | sha256 prefix | what its section numbers mean |
   |---|---|---|---|
   | *TalesRunner Server Emulator — Task 14: Legacy System Recovery & R187237 Compatibility* (564 lines) | 2026-11-14 00:39 Thailand | `ab98c45b1d6e7dc9` | §1 Project Background, whose **Compatibility Strategy** list carries "Do not invent missing protocol mappings" (`:36`) and "Do not replace existing systems with simplified mock implementations" (`:37`) · §2 Confirmed Bugs — **Priority 1–5** · §3 Work Method — Phases A–E · **§4 Database Safety** (`:373`) · **§5 Source Lineage and Legacy Comparison** (`:402`) · §6 Development Scope and Execution Order · §7 Required Deliverables · §8 Git and Change Safety · §9 Immediate Starting Instructions |
   | *TASK 14 — FULL LEGACY SYSTEM RECOVERY: Live Findings Stabilization + Shu Transformation System Recovery* (672 lines) | 2026-11-15 21:31 Thailand | `b0f36895261f0bbb` | §0 Execution Mode · §1 Main Objective (`:67` "Do not start Task 14.5 Events.") · **§2 seventeen numbered Strict Project Rules** + a **Database Safety** subsection (`:89-104`) · §3 Owner Live Findings · **§4 Track A — Shop Purchase Limit** · **§5 Track B — Wardrobe / Unequip** · §6 Track C Equipment/Durability/Repair · §7 Track D — Shu · §8 Track E — Farm / Public Park · §9 Track F — Daily Check-in (`:467` "Do not create reward schedules or invent Reward IDs.") · §10 Cross-system · §11 Testing & Release (6-level ladder, `:516` "Never claim Live Client Verified without owner testing.") · §12 Autonomous Execution Plan · §14 Required Reports · §15 Overall Status Rules |

   Both govern, and they are not the same text: the 11-15 document restates the 11-14 rules in its own numbering and adds the Shu and live-findings tracks, while the 11-14 document is the one 14.1–14.4 were written against — it predates the second by a day. So the same number points at different content: **§4 is Database Safety there and Track A — Shop here; §5 is Source Lineage there and Track B — Wardrobe here; §2 is the five priorities there and the seventeen rules here.** The rule this increment adopts for its own writing: a bare "§N" means the 2026-11-15 document (the instruction 14.6 is executing), and a pointer into the 2026-11-14 document is labelled with its date.
6. **Retraction of item 5 as first drafted.** The version of this item that was in the file until ~an hour ago claimed three citations "point at task sections that do not contain the text they attribute" and that the quoted sentences "do not appear anywhere in the task". Both halves are false, and the failure mode is exactly item 5's: it was checked against the 2026-11-15 document only. Re-verified verbatim in the 2026-11-14 document —
   - "Do not guess the newer reward schedule or invent reward values." — **:247**, inside §2 **Priority 4 — Daily Check-in**.
   - "If newer reward definitions are unavailable, implement only the verified compatible system and document the missing configuration rather than inventing rewards." — **:265**, the closing line of the same priority.
   - "Do not invent table or column names." — **:386**; "Wait for explicit owner authorization before applying it." — **:396**; both inside **§4 Database Safety**.
   - **§5 Source Lineage and Legacy Comparison** — title `:402`, and its first instruction "Investigate whether the current implementation is actually derived from the 2021 source…" at `:404`.
   - "Event work must begin only after the four priorities above have been resolved and tested." — **:271** (§2 Priority 5 — Events), and §6:468 "Begin only after 14.1–14.4 are complete."
   - "Do not report success based only on compilation." — **:351** (§3 Phase D).
   - "Do not replace existing systems with simplified mock implementations." — **:37**.
   Therefore [Task14_4_DailyCheckin_Recovery.md:226](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/Task14_4_DailyCheckin_Recovery.md#L226) and `:357`, and [Task14_3_Farm_Recovery.md:80](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/Task14_3_Farm_Recovery.md#L80), were correct when written and are correct now; they name the 2026-11-14 document's §2 P4 and §4. Neither committed report was edited in either pass, which §2 rule 15 of the 2026-11-15 document requires regardless. What changed as a result of this retraction is only the *reasoning* recorded in `Task14_Overall_Progress.md` §1 and §4 and in §5 `ATT-2` of that document: their citations now name the document instead of being re-pointed, and §5/§8 of this report keep citing the 2026-11-15 sections because 14.6 is executing that one. The substance — nothing invented, no query executed, the starter dump read as text only — was never in doubt in either version of this item.

## 2. Phase B — root-cause table (§12 phase B format)

| # | Issue (owner's words) | Source evidence | Runtime evidence | Root cause | Affected files | Confidence |
|---|---|---|---|---|---|---|
| A1 | Purchases go past the monthly limit | `ShopHandle.cs:418-450` calls `usp_shopBuyProductItemDescNum_New`; the limit refusal is mapped at `ShopHandle.cs:521-523`; the branch the procedure gates on is `shopKind`, read at `ShopHandle.cs:26`; `:40-44` remaps the item identifier only when the kind is already 4020, not the shop kind | 55 purchase requests: 54 `shopKind=4020`, one `shopKind=4012` with sell number 0 (census `C-body/shop-purchase-request`, `D-note`); 55 replies — **50 successes and 5 refusals**, 3 of them reason 37 (all on sell number 40644) and 2 reason 4 `eShopFailed_REASON_ALREADY_HAVE_ITEM` (40673, 40674); `D-buy` names all 22 distinct (itemDescNum, sellItemNum) pairs with counts | The enforcement code runs and can refuse. Over-limit successes are **consistent with missing limit rows for the sell numbers actually on sale**, but the live-data cause remains LIKELY rather than confirmed: the six sell numbers bought 4–7 times each never refused, while 40644 refused after its first success. The retained starter dump cannot speak for the live DB (§6 ask SHOP-LIMIT-1) | [ShopHandle.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShopHandle.cs) | Enforcement: CONFIRMED. Data gap: LIKELY, gated on live DB read |
| A2 | The limit UI shows 0/3 while buying works | `GetShopUserBuyList_ACK.cs:12-19` discards all three constructor arguments and writes four zero Int32s; the real counts are loaded and thrown away at `ShopHandle.cs:989-1026` | 53 requests (`C-body/shop-user-buy-count-request`, len=3) each answered by one identical 16-zero-byte payload — `D3-buycount` shows exactly **1** distinct ACK payload across all 53 frames, and 8 distinct one-byte request selectors | The counter is a serializer no-op. This is a second, independent defect from A1: fixing A1 changes nothing on screen. The task's instruction "Do not fix only the UI counter" is honoured by treating them separately | [GetShopUserBuyList_ACK.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet.Send/GetShopUserBuyList_ACK.cs) | CONFIRMED (source and wire) |
| B1 | Unequipped gear reappears | `MyRoomHandle.cs:1283-1296` reads only (Int32 itemDescNum, Boolean on/off) — **the request cannot name a character**; `:2097-2100` passes only `UserNum` + `ItemDescNum`; `usp_item_Off`'s only write is `UPDATE tblAvatarUser ... fdUsing = 0` (SQL:40469); the guard `usp_hasUserItem` passes character-table rows (SQL:37102-37103); the list reads `fdUsing` from `tblAvatarUser UNION tblAvatarUserCharacter` (SQL:30758-30820) | 8 connections sent the toggle (`A-wardrobe-RX`, RX 118→1956, live 2026-11-13T11:49:03Z → 2026-11-15T05:28:42Z); 5 unequip requests (`D4-onoff`: 85853 on=0 ×3, 105207 on=0 ×2) and **zero** `usp_item_Off` errors (`D6-errorlines`) — the guard let all five through and the procedure answered without error; `D5-bagstate` shows the server reporting `using=1` for both toggled items after they were equipped | Write scope (one table) is narrower than read scope (union of two) and narrower than the guard (either table). An item whose authoritative row lives in `tblAvatarUserCharacter` cannot be unequipped: the call succeeds, the in-session state changes (`MyRoomHandle.cs:2112`), and the next list read returns the untouched row. Fixing it is a stored-procedure scope change → §6 ask DB-1, owner approval required | [MyRoomHandle.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs) | CONFIRMED in source; runtime-consistent; per-item provenance UNKNOWN |
| B2 | (new, found here) the wardrobe answer leaves on a number the client does not own | CSV `csv/trgame_unpacked_opcode.csv:711` names wire **716** `eServer_ITEM_ONOFF_ACK` (layout `b4 b4 b4 b4`); manifest row [R187237OpcodeTable.cs:267](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs#L267) `("eServer_ITEM_ONOFF_ACK", 716, 1408)`; logical at `Opcodes.cs:52`; sender at `MyRoomHandle.cs:2119` | 6 register rows and 12 dump frames of `S->C raw 1408 logical 1408 mapping_applied=no` (`A-wardrobe-TX-unmapped`, 19 bytes each), **0** on wire 716. The CSV calls 1408 something else entirely: `eServer_RAINBOWLEAGUE_DISPOSITION_REWARD_FAILED_ACK` (`csv/trgame_unpacked_opcode.csv:1399`) | The TX pair existed in the manifest but the chain-guard walk never kept it, so the reply passed through untranslated. **Repaired in this increment** as a demanded TX pair (logical 1408 → wire 716); net-zero, one-for-one against a rival that provably cannot fire (§5) | [BroadTestMappingSet.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs) | CONFIRMED (defect); repair Resolver Verified, not Live Verified |
| C1 | Some equipment cannot be used at all | `Handle_ItemOnOff` special-cases item 58018 with `!ChangedTalesBook` (`MyRoomHandle.cs:1288-1291`); every other toggle calls `usp_item_On`, whose guard raises `item on failed - invalid itemnum!!` | `D6-attribution`: **all 24** `usp_item_On` failures sit within 800 ms of a 58018 request, and the branch's own arithmetic predicts exactly `frames - connections = 28 - 4 = 24`. The three items the owner really toggled — 85853, 105207, 109687 — produced **0** failures in 7 equip requests. `D6-closure` then closes the loop: `40 - 4 - 24 = 12` predicted agent replies, 12 replies measured | The captured "unusable" signal is one item, 58018, requested 28 times by 4 sessions and rejected every time the TalesBook latch was already set. Per the task's instruction to investigate each item independently: 85853 / 105207 / 109687 are **not** explained by the equip path and their replies reached the client on the wrong wire (B2) | [MyRoomHandle.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs) | CONFIRMED for 58018; UNKNOWN for the other three |
| C2 | Gear arrives with durability gone; repair does not restore usability | There is no durability counter and no broken flag: `tblAvatarUser` (SQL:9768) and `tblAvatarUserCharacter` (SQL:9822) carry `fdExpireDateTime`, and "durability" in this codebase is that column. `usp_alchemist_repairItem` (SQL:15172) writes `fdExpireDateTime` on **`tblAvatarUser` only** (census `G-scope`) — the same single-table asymmetry as B1 | `D5-bagstate` decodes the two items the owner toggled out of the reply bodies: 109687 `m_tGot=2026-11-14T19:23:29Z`, `m_expireTime=2026-12-14T19:23:29Z` (30 days of life at the moment it appeared); 85853 got 2026-11-13T12:38:38Z, expire 2027-07-11T11:48:22Z. Both `hasExpireTime=1`. Starter data supports mass-depleted grants for only 3 of 22,754 expiring descriptions (`G-expire`: 36751/36752/36753) | **"Arrives depleted" is not supported for any item observed arriving** — both decoded grants have future expiry. Repair genuinely cannot extend character-table gear (single-table write). The task's warning "do not assume Durability = 0 and Broken State are equivalent" resolves differently: this schema cannot express a broken state at all, so any such claim from the client is a rendering of `fdExpireDateTime` only | [MyRoomHandle.cs:2026](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/MyRoomHandle.cs#L2026) | CONFIRMED for repair scope; the arrival claim is UNSUPPORTED by retained data, not disproved in general |
| E1 | Farm / Park | 16 `usp_farm_*` procedures and the farm positions of `usp_hasUserItem` exist | Farm opcodes are refused by the resolver chain guard; activating them costs live pairs | Unchanged blocker. Kept blocked per §15: **BLOCKED — Owner Decision** | [BroadTestMappingSet.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs) | BLOCKED |
| F1 | Daily check-in | RX 1615→273 kept; answer written by `AttendanceHandle.cs:25`; TX demand `logical 197 → wire 1731` | Now observed live three times over, and the symptom it was for is gone: the two pre-repair connections retained in the dump asked **22,377** and **21,553** times and got 197 back each time; the three connections on the 03:43 build each asked **once** and each got one `S->C 1731 map=yes` 7–17 ms later (§7.6 has the frames). `C-body/daily-checkin-ack` 3 frames of 10 bytes | Routing repaired **and measured on a booted build**. The payload is 8 zero bytes, so reward-content correctness stays unverified and `ATT-1`/`ATT-2` still gate what the panel can show | [BroadTestMappingSet.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs) | CONFIRMED at capture level (§7.6); live rendering unverified |

## 3. Track A — shop purchase and its limit

Routing is not the remaining problem and is no longer claimed as such: RX `1789 → 142` is live on 3 connections (`A-demand-RX`), all 55 retained purchase bodies decode against the handler's own offsets (`ShopHandle.cs:30-39`, 56-byte records, `sellItemNum` at record offset 52), and 49 replies of 87 bytes + 1 of 99 + 5 of 6 came back on the kept TX pair `656 → 157` (`A-kept-TX`). The 6-byte frames are `ShopBuyItemFail_New.cs:13-23` writing one Int32 reason.

The limit question splits cleanly because the reason code is readable. `eShopFailed_REASON.cs` declares 41 members and the member order is the value, so `37` is `eShopFailed_REASON_NO_RENWAL_SHOP_ITEM_INVALID_COUNT` — the exact code `ShopHandle.cs:521-523` maps from the procedure's `not enough limit count` signal. Measured per sell number (`D2-outcome`):

- refused: 40644 → 1 success then 3 refusals; 40673 → 1 success then `ALREADY_HAVE_ITEM(4)`; 40674 → `ALREADY_HAVE_ITEM(4)`.
- never refused despite 4–7 purchases each: 40068 (7), 42159 (7), 40652 (6), 42484 (5), 42711 (4), 415 (4).

That contrast is the finding. The refusals prove that a limit-enforcement path executes for 40644; they do not prove that every product uses the same threshold or that all enforcement behavior is correct. The six repeatedly successful sale numbers need their actual live limit rows checked. The retained starter dump cannot settle it — its `essenshopitemselllist` runs 22–17103 (15,540 rows), but **19 of 22 live sell numbers do not exist in the starter data at all** (`G-sell`). Asking the code for a fourth answer would be guessing.

What is already proven about the counter is enough to fix it once the layout is known: `ShopHandle.cs:989-1026` builds `ShopBuyCountList { ShopDisplayNum, DayPurchasingLimit, MonthPurchasingLimit, TotalPurchasingLimit }` from result set 2 of `usp_renewalShop_getUserBuyList` (SQL:47802) and then throws it away (`GetShopUserBuyList_ACK.cs:12-19`, `_ = UserBuyCountList;`). The wire confirms the throw-away: 53 identical payloads. What is **not** derivable from any retained artifact is the record layout the R187237 client expects on wire 1681 — the CSV says `b4`, which names a field type, not the record. Per §2 ("do not invent packet layouts") no serializer was written. See ask SHOP-LIMIT-2.

## 4. Track B — wardrobe, unequip, and the reply wire

The three-way split §15 requires holds, with one repair and one new blocker-shaped fact added:

- **Routing (request): CONFIRMED working.** RX `118 → 1956` live on 8 connections; 40 bodies decoded (`D4-onoff`) as `Int32 itemDescNum` + `Boolean on/off`, exactly the two reads at `MyRoomHandle.cs:1286-1287`. The 8th byte of each frame is retained and left uninterpreted — the handler never reads it (census `D4-onoff` note lists the distinct values).
- **Routing (reply): was broken, repaired here.** B2 in the table. This is the reply half of the same complaint and the only production change this report ships.
- **Inventory payload: readable and layout-verified; client rendering remains UNVERIFIED.** The bag reply layout is derivable from its own serializer (`GET_AVATAR_ITEMS_ACK.cs:12-30` + `NetItemInfo.cs:5-17`): 13-byte header, 36-byte records. All 28 retained `S->C raw 1438` frames match `13 + 36n` exactly and no frame repeats a `descNum` (`D5-bagack`), which is the check that the derivation is right; the `m_expireTime` / `m_tGot` values then decode as epoch-milliseconds landing on the session timeline. Rendering correctness on screen remains the owner's call.
- **Unequip persistence: BROKEN, root cause CONFIRMED in source, fix needs owner-approved DB work.** B1 in the table. The honest limit: the reply cannot say which table a row came from (§1 correction 4), so this campaign cannot name the affected items from the wire alone. It needs the read-only query in ask DB-1.

## 5. The production change shipped here

One demanded TX pair, in the same mechanism the six earlier demands use, at [AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs):

```csharp
new KeyValuePair<ushort, ushort>(1408, 716),   // eServer_ITEM_ONOFF_ACK, logical -> client wire
```

* It is not a new mapping: it is manifest row `R187237OpcodeTable.cs:267`, projected TX `logical → raw`, validated by the shipped `assertManifestRows` guard in the walk.
* It is not an authorization: `ApprovedRxEntries` / `ApprovedTxEntries` are untouched (still 5 RX / 3 TX, asserted in `Task14LobbySystemsAcceptance` A11–A12).
* Measured cost, from the shipped walk rather than by argument: the TX set keeps the pair and loses exactly one — `eServer_GET_SERVER_TIME_REQ` (logical 716 → wire 217, `R187237OpcodeTable.cs:114`). That rival could never have fired in this assembly: 0 S->C register rows and 0 S->C dump frames carry logical 716, and 0 carry wire 217 outbound (its 28 rows are all C->S — the request side, a different map). Populations stay 470 kept / 164 excluded in TX; RX is untouched at 470 / 165.
* No chain guard is bypassed; the pair is seeded before the walk, which is the mechanism that exists for capture-decided conflicts, and the resolver still refuses to construct if a chain is introduced.

## 6. What the owner has to decide or supply (nothing here is blocking on me)

| Ask | Needed because | What unblocks | Blocking until answered |
|---|---|---|---|
| **SHOP-LIMIT-1** — read-only `SELECT` against the live DB: for each sell number the owner actually bought (40068, 42159, 40652, 42484, 42711, 415, 42710, 40644, 40673, 40674 and the 12 singletons in census `D-buy`), the matching `EssenShopItemSellList` row and every `EssenShopBuyLimitCount` row for its display number, with `fdDayPurchasingLimit` / `fdMonthPurchasingLimit` / `fdTotalPurchasingLimit`. Table and column names are taken from the starter dump's own `CREATE TABLE` text (SQL:6080, SQL:5948), not guessed. | A1's remaining half lives only in live data; the starter dump lacks 19 of 22 live sell numbers | Closes A1 as CONFIRMED or replaces it with the specific missing rows | Task 14.2 "Purchase Limit" stays LIKELY, not CONFIRMED |
| **SHOP-LIMIT-2** — one capture (or the client's own struct) of a `SHOP_USER_BUY_COUNT_LIST` (wire 1681) payload from a working R187237 client | A2's fix is a serializer; the record layout is not derivable from any retained artifact and inventing one is forbidden | Lets the loaded counts be written instead of discarded | A2 stays a proven defect with no code change |
| **DB-1** — approval for a migration proposal (with rollback, prepared as evidence before execution) that aligns write scope with read scope: `usp_item_Off` / `usp_item_On` / `usp_alchemist_repairItem` currently write `tblAvatarUser` only (SQL:40469, SQL:40532-40543, SQL:15172) while the list reads the union of both ownership tables (SQL:30758-30820) and the guard accepts either (SQL:37102-37103) | B1 and C2's repair scope. No DDL, no data change, no procedure execution is performed by this campaign — investigation was text-only | Unblocks the actual unequip persistence fix | B1 and C2 stay "root cause CONFIRMED, fix not implemented" |
| **LIVE-1** — one owner pass on the new binaries (built 2026-11-15 22:18 Thailand): unequip an item, watch for the answer on wire 716, then relog and check whether it stayed off | The B2 repair and the B1 residual can only be separated by a live re-test. The corpus's last bag reload (05:28:42Z) precedes the last unequip attempts (05:29–05:42Z), so the reappear itself was never captured end to end | Promotes B2 to Live Client Verified and isolates B1 | B2 sits at §11 rung **4** — Source Verified + Resolver Verified + Offline Automated Test + Release Build — until the 22:18 binaries are booted (rung 5) and the owner reports what rendered (rung 6). §7.4 says the same. |

## 7. Tests and build

### 7.1 The sweep — 42 runners, 35 PASS / 5 FAIL / 2 SKIPPED

`bash tools/run_task14_1_sweep.sh`, finished 2026-11-15 22:45 Thailand; full log `%TEMP%/task14_1_final_sweep.log` (414,251 bytes). Every runner is the shipped script with its own guards, so a red below is the runner's own refusal, never this script's judgement.

The two SKIPPED are permanent and deliberate:

| Runner | Verdict | Why |
|---|---|---|
| `tools/run_increment22_mutation_controls.sh` | **SKIPPED** | not run at the owner's standing instruction. An earlier sweep in this campaign globbed `tools/run_*.sh` and ran it anyway; that is recorded as a violation, its result was voided, and the exclusion is codified in the sweep script. Reported SKIPPED, never PASS. |
| `tools/run_task14_1_sweep.sh` | **SKIPPED** | itself — running it would recurse. |

All five FAILs are accounted for; none is a regression in behaviour:

| Runner | Its own refusal, verbatim from the log | Reading |
|---|---|---|
| `run_increment22_scratch_dryrun.sh` | `PREFLIGHT FAILED: expected 2 empty approval lists in AgentServer/AgentServer.Structuring.Opcode/R187237OpcodeTable.cs, found 0. An activation exists in the shipped tree; these scratch scenarios would no longer describe it.` | red-by-design (recorded in `Task14_1_Wardrobe_Recovery.md` §11.1). It refuses an armed tree because its scenarios describe the dormant one. |
| `run_increment24_scratch_dryrun.sh` | `REFUSING to re-render reports/Task12/Task13/Task13_Increment24_ScratchActivationDryRun.md: that record describes the state "ARMED_APPROVED — armed rx=4 tx=2 gates=on/on permitted=6" but this tree is in the state "ARMED_APPROVED — armed rx=5 tx=3 gates=on/on permitted=8"` | red-by-design. Same guard, one activation later. |
| `run_increment24_validation.sh` | `PREFLIGHT FAILED: …PreActivationValidation.md is the record of a DORMANT … tree and this tree is ARMED_APPROVED — armed rx=5 tx=3 gates=on/on permitted=8. That file is evidence of section 2 and regenerating it here would overwrite it.` | red-by-design. It protects a historical artifact; the replacement record already exists (`Task13_Increment25_Validation.md`). |
| `run_task14_2_acceptance.sh` | `NOT REPRODUCIBLE: the shipped census does not match a fresh run of the generator.` — register header moved `input_rows 4226 → 4804`, `input_connections 31 → 34`, span end `2026-11-14T19:23:11.600Z → 2026-11-15T05:39:46.240Z`, subjects `{"traffic":41,"zero":13} → {"traffic":46,"zero":12}` | step-0 corpus guard, not a code failure. See §7.3. |
| `run_task14_3_4_acceptance.sh` | same refusal, same header delta, subjects `{"traffic":15,"zero":27} → {"traffic":23,"zero":19}` | step-0 corpus guard, not a code failure. See §7.3. |

### 7.2 The three suites that judge this increment's production change

| Suite | Result | What it pins |
|---|---|---|
| `run_task14_1_acceptance.sh` → `Task14InventoryRoutingAcceptance.cs` | **PASS — 72 checks** (in the sweep) | the wardrobe RX pair, the bag reply layout and the new TX demand `1408 → 716`. |
| direct step-1 compile + run of `Task14LobbySystemsAcceptance.cs` | **PASS — 105 checks, exit 0** (`%TEMP%/t14_lobby_step1.log`) | A11/A12 authorization (5 RX / 3 TX, unchanged), the seven TX demands, the farm chain-guard refusal. Step 0b ran first and is green: `RX demand 1967->1955: kept=true cost=1`, `TX demand 197->1731: kept=true cost=1`, farm candidate `kept=470->469` and `cost: 2 manifest row(s)`. |
| direct step-1 compile + run of `Task14ShopPurchaseAcceptance.cs` | **PASS — 117 checks, exit 0** (`%TEMP%/t14_shop_step1.log`) | the shop purchase RX demand, four shop TX demands, and their displacement costs. Step 0b first: the frozen pre-activation census still pins `rows=4031 connections=29 sha256=f866aaa7…`. |

The suites were run directly because their step 0 refuses first (§7.3). `CSC` is the shipped Roslyn compiler, sources are the real decision-makers (`Conf`, `Opcodes`, both resolvers, `R187237OpcodeTable`, `ProtocolProfile`, `BroadTestMappingSet`, `AuthorizationArgs`), and the authorization comes from `node tools/approved_activation_set.js --flags` rather than a literal in the test.

**Every test edit this increment made, listed, because "no test was weakened" has to be checkable:** three existing assertions moved and three were added, all of them counts of demands in the table §5 changed, plus the new pairs' own checks.
- [tools/tests/Task14LobbySystemsAcceptance.cs:306](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14LobbySystemsAcceptance.cs#L306) A13 `dtx.Count == 6 → 7`; [:795](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14LobbySystemsAcceptance.cs#L795) F07 `demandRows == 9 → 10`.
- [tools/tests/Task14ShopPurchaseAcceptance.cs:291](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14ShopPurchaseAcceptance.cs#L291) A12 `dtx.Count == 6 → 7`.
- [tools/tests/Task14InventoryRoutingAcceptance.cs:315-320](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14InventoryRoutingAcceptance.cs#L315) three **new** checks: A12 the table emits `1408 → 716`, A13 the displaced rival `716` is no longer a TX key, A14 the request side `118 → 1956` is untouched.

No expectation was loosened, no corpus number in an existing assertion was changed, and the demand counts still mean "and no more".

### 7.3 Why the two step-0 guards were left red instead of refreshed

The designed response to a grown register is `node tools/gen_task14_3_4_census.js` / `gen_task14_2_shop_census.js`, then re-read every claim against the new numbers. That was attempted. Refreshing moves seven corpus-pinned assertions, each of which states a measured fact about the *older* corpus that its own report quotes: [Task14LobbySystemsAcceptance.cs:689](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14LobbySystemsAcceptance.cs#L689) E09, [:700](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14LobbySystemsAcceptance.cs#L700) E12, [:726](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14LobbySystemsAcceptance.cs#L726) E16, [:728](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14LobbySystemsAcceptance.cs#L728) E17, [:731](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14LobbySystemsAcceptance.cs#L731) E18, and [Task14ShopPurchaseAcceptance.cs:664](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14ShopPurchaseAcceptance.cs#L664) G04, [:669](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14ShopPurchaseAcceptance.cs#L669) G05.

Re-pinning all seven in the same breath as shipping a repair would look exactly like loosening tests to get green, and the §11 rule forbids it. So both artifacts were reverted to the committed 4,226-row render (`git checkout -- reports/Task14/evidence/Task14_2_shop_wire_census_post_activation.tsv reports/Task14/evidence/Task14_3_4_lobby_systems_census.tsv`), no published measurement was overwritten, the reds stay visible, and the refresh is handed to §10 as its own task with the deltas named. The new live-findings census in this increment is deliberately a **separate, current-corpus** file (`Task14_live_findings_census.tsv`, `registerRows=4804`, `dumpFrames=106196`) so it does not disturb the pinned ones.

### 7.4 Release build

`MSBuild TR_SERVER.sln -t:Rebuild -p:Configuration=Release` at 2026-11-15 22:18 Thailand (log `%TEMP%/build_task14_6.log`): the solution produced its outputs — `AgentServer -> bin\AgentServer.exe`, `RoomServer -> bin\RoomServer.exe`, `CommunityAgentServer`, `TRServerSetup` — with **0 `: error` lines** and 123 `: warning` lines, in the pre-existing categories CS0169 (55), CS0414 (24), CS0649 (21), CS0219 (9), CS0618 (6), CS0661 (4), and CS0660 (4), none introduced here (nothing was changed to silence a warning). `bin/AgentServer.exe` 1,684,992 B @ 22:18:55, `bin/RoomServer.exe` 764,928 B @ 22:18:59 Thailand. **The §5 repair
therefore stops at rung 4 of §11** — Source Verified, Resolver Verified, Offline Automated Test, Release Build —
because `tasklist` shows no server process and no boot of the 22:18 binaries has happened: rung 5 needs a build
that has actually run with this pair in it, and rung 6 is the owner's (LIVE-1). The rung-5 credit this report does
claim belongs to the demands already measured inside the 03:43 boots — `RX 1967→1955`, `TX 197→1731` — which are
older rows in the same table, not this one.

### 7.5 Files this increment touched

| Path | Kind | Note |
|---|---|---|
| [AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Structuring.Opcode/BroadTestMappingSet.cs) | **production** | one demanded TX pair `1408 → 716`, §5. The only shipped-code change. |
| [tools/gen_task14_live_findings_census.js](file:///D:/TRTH_SERVER_20261028-main/tools/gen_task14_live_findings_census.js) | tool (new) | the instrument behind every number in this report and in the Shu report. |
| [tools/explain_broad_mapping_walk.js](file:///D:/TRTH_SERVER_20261028-main/tools/explain_broad_mapping_walk.js) | tool | `walkWith()` exposed so a renumber can be measured in a mirror instead of applied. |
| [tools/tests/Task14LobbySystemsAcceptance.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14LobbySystemsAcceptance.cs) | test | A13 and F07 follow the 7th demand, §7.2. |
| [tools/tests/Task14ShopPurchaseAcceptance.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14ShopPurchaseAcceptance.cs), [tools/tests/Task14InventoryRoutingAcceptance.cs](file:///D:/TRTH_SERVER_20261028-main/tools/tests/Task14InventoryRoutingAcceptance.cs) | test | shop A12 follows the same count; inventory gains A12–A14 for the repair itself. |
| [reports/Task14/evidence/Task14_live_findings_census.tsv](file:///D:/TRTH_SERVER_20261028-main/reports/Task14/evidence/Task14_live_findings_census.tsv) | evidence (new) | 158 rows, `sha256 a886173f7cd1…`, re-renderable. |

### 7.6 The measurement §12 of the 14.4 report named "the single best measure", now available

§12 step 8 of [`Task14_4_DailyCheckin_Recovery.md`](Task14_4_DailyCheckin_Recovery.md) ends with: *"The `raw=1615` warning count before and after is the single best measure of whether this increment did what it says."* The owner has since booted the 03:43 build twice more (three connections). Counting **frames**, not register tuples, in the retained dump:

| Boot | Connection | `C->S 1615` requests | Answer wire | Answers |
|---|---|---|---|---|
| pre-repair, 2026-11-13T13:13:24.934Z → 13:20:17.968Z (6 min 53 s) | `89811caa-000001` | **22,377** | `S->C 197` | 22,377 |
| pre-repair, 2026-11-14T19:17:36.191Z → 19:23:46.813Z (6 min 11 s) | `190e7c4a-000002` | **21,553** | `S->C 197` | 21,553 |
| on the 03:43 build, 01:31:12.054Z | `af0d4588-000001` | **1** | `S->C 1731` | 1 |
| on the 03:43 build, 01:33:18.016Z | `af0d4588-000002` | **1** | `S->C 1731` | 1 |
| on the 03:43 build, 05:28:42.648Z | `c6666f68-000001` | **1** | `S->C 1731` | 1 |

43,930 retained requests against 0 wire 1731 before the demand; **3 retained requests against 3 answers on 1731 after it**, one per connection, none repeated. Each round trip is intact in the body: request `C->S 1615 → logical 273 map=yes pkt=3`, then 7–17 ms later `S->C 1731 → logical 197 map=yes flag=remap pkt=10 hex=C3-06-00-00-00-00-00-00-00-00` — the 2-byte opcode prefix `C3-06` = 1731 and eight zero bytes of payload.

What that does and does not prove. It is a **CAPTURE-OBSERVED** answer to the question the 14.4 report left open: the retry storm was caused by the answer's addressing, and correcting it stopped the storm dead — the client asked once, was answered once, on a number it recognises, and stopped hammering. It is **not** level 6: nobody but the owner can say the panel displayed anything, and the payload is eight zero bytes, which is consistent with §5's `ATT-2` (the shipped schedule ends 2026-10-31, so there is nothing to show for today). "Check-in works" is still not a claim this campaign makes.

One further line from the same corpus, which promotes a predicted refusal to an observed one: the boot log `bin/Logs/Agent/Error/20261115_122736_Agent.log` contains exactly one

```
2026-11-15 12:28:56.904 +07:00 [ERR] NewAttendance schedule missing: D:\TRTH_SERVER_20261028-main\bin\Logs\script\attendancerenewal\essennewattendancereward.txt
```

74 s after that session's login burst. `ATT-1` said the file is absent and the handler refuses fail-closed; §12 step 5 of the 14.4 report said the expected outcome of a claim attempt today is that line and nothing else. That is what the log contains — so the claim path is now **runtime-observed refusing for the recorded reason**, which is the outcome the increment predicted, not a new defect.

### 7.7 Delivery verification — 2026-11-16

Production/tools/tests commit: **`5a8bc0d5ade2296a23b22d0892fc3ea792a551f2`**. This report and its evidence
ship in the following commit. No push was performed.

The inventory runner was re-run: **72 PASS**. Shop and lobby were compiled with their runners' source lists
and authorization flags, then run directly: **117 / 105 PASS**. Their full runners remain blocked by the
step-0 corpus mismatch; temporary regenerations differ from the pinned shop/lobby artifacts by 55 / 28 lines.
Logs are under `%TEMP%/task14_6_delivery_tIBpaI/` (`inventory.log`, `shop_step1.log`, `lobby_step1.log`).
The live-findings census was regenerated to that temporary directory and matches the delivered snapshot
exactly after ignoring only its `generated=` timestamp. No pinned evidence was replaced.

Independent totals confirm 50 successful purchase replies and five refusals (37 × 3, 4 × 2), plus 24 equip
failures attributed to 58018. They also correct an earlier overstatement: only **54** requests carry shopKind
4020; one carries **4012** with sell number 0. `ShopHandle.cs:40-44` remaps the item identifier when the kind is
already 4020; it does not convert 4012 to 4020. The renewal-limit diagnosis applies to the 4020 subset.
The generator's introductory comment and row A1 were corrected; its emitted measurements did not change.

The historical build log still contains 123 warning diagnostics and zero errors; no new build or server boot
was performed for this delivery. Executable timestamps remain 22:18:55–59 Thailand on November 15, and no
server process was present at the verification check. Git whitespace review reports three existing delivery
findings (generator line 17; census lines 119–120), plus LF→CRLF warnings on four C# files; no mass conversion
or manual evidence cleanup was performed. The regenerated Increment25 validation report remains unstaged.

## 8. Known limitations

1. **Nothing here is Live Client Verified.** Every wire claim is a retained capture or a compiled resolver answering a synthetic question. §7.6's frames come from a build the owner booted, so 14.4's routing is capture-observed on a running server; the §5 repair is in the 22:18 build, which has never been booted, so it has never been seen by a client.
2. **The corpus is a moving target and the pinned artifacts are not.** Reports cite a 4,226-row register; the deployed register is 4,804 rows / 34 connections. §1, §2, §3 and §4 of this report are computed from the current one, the Task 14.2/14.3/14.4 reports from the older one, and the two step-0 guards exist precisely to make that visible rather than silent.
3. **The wire cannot name the owner of a bag row.** §1 correction 4 — `usp_getCharacterAvatarItem` reads `character`/`position`/`kind` from `EssenAvatarItemCPKRef` (SQL:30758-30820), so B1's per-item provenance is UNKNOWN until ask DB-1 is answered.
4. **"Durability" and "broken" do not exist as states.** The schema has `fdExpireDateTime` and nothing else (SQL:9768, SQL:9822). Any client-side broken/durability display is a rendering of expiry; the campaign cannot verify what the client draws from it.
5. **Two items decoded, not all.** `D5-bagstate` reads the expiry of the two items the owner happened to toggle. It says nothing about the 22,752 other expiring descriptions.
6. **Live account identifiers stay out of everything.** The register and the Agent logs were only ever read through `sed -E 's/user:[A-Za-z0-9_]+/user:<redacted>/g'`; no name appears in this report or in the census.
7. **A pre-existing privacy hazard was found, not shipped by this increment.** [AgentServer/AgentServer.Packet/ShuSystemHandle.cs:213-218](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShuSystemHandle.cs#L213) writes `currentAccount.UserID` at Warning level inside `if (Conf.ProtocolDebug)` — the Shu `ExploreCheck` path — and `ProtocolDebug` is on in `bin/settings.ini:29` today. Two more sites do the same at [:601](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShuSystemHandle.cs#L601) and [:637](file:///D:/TRTH_SERVER_20261028-main/AgentServer/AgentServer.Packet/ShuSystemHandle.cs#L637). Recorded as a hazard for the owner's decision; no source was changed to suit a test or a taste, and no account name appears in this campaign's artifacts.
8. **No file under `database/` was created, altered or moved.** The starter SQL is read as text; no procedure was executed and no connection was opened.

## 9. Blockers

| ID | Status | Blocked on |
|---|---|---|
| SHOP-LIMIT-1, SHOP-LIMIT-2, DB-1, LIVE-1 | **BLOCKED — Owner Decision / Owner Data** | §6, in order: a read-only live `SELECT`, one client-side capture of wire 1681, approval for a migration proposal, one live pass. |
| Task 14.3 Farm (E1) | **BLOCKED — Owner Decision** | unchanged per §8 of the task; the refusal and its measured cost are in `Task14_3_Farm_Recovery.md` and are still green in §7.2. |
| Shu transformation (14.6) | **BLOCKED — Owner Decision (opcode collision)** | `reports/Task14/Task14_Shu_System_Recovery.md`. Root cause is confirmed and the collision is measured; the remaining step changes an agent-side logical number, which §2 forbids doing unilaterally. |
| Task 14.5 Events | **NOT STARTED — BLOCKED** | per the task's own gating. |

## 10. Next actions

1. **Owner:** answer §6. LIVE-1 is the only one that promotes anything this increment shipped.
2. **Refresh-and-re-pin pass (do it alone, not inside a repair):** regenerate `Task14_2_shop_wire_census_post_activation.tsv` and `Task14_3_4_lobby_systems_census.tsv`, then re-read each of E09, E12, E16, E17, E18, G04, G05 against the fresh numbers and change only what the new census measures, quoting the new row. If a claim's *meaning* changes rather than its number, the report changes too — not the assertion. Both step-0 guards then go green on their own.
3. **Owner, or a decision to make it mine:** the Shu renumber measured in the Shu report (`eServer_CHANNEL_INFO_REQ` logical 1979 → 1961) is a one-line production edit whose whole cost is measured in the walk mirror. It needs approval before it is applied, and it needs a live client afterwards to be called a fix.
4. **CAPTURE-1 (#201)** still open and independent: retained bodies survive rotation, but a session long enough to cover a bag reload plus a relog has not been captured.
5. Do not re-run `tools/run_increment22_mutation_controls.sh`. Ever. Report it SKIPPED.

## 11. §15 status table for this report's scope

| Item | Status | Level reached (§11 ladder) |
|---|---|---|
| 14.1 Wardrobe — Routing (request) | REPAIRED, working | Resolver Verified + historical Capture-Observed |
| 14.1 Wardrobe — Routing (reply) | REPAIRED here (`1408 → 716`) | Source Verified + Resolver Verified + Offline Automated Test + Release Build. **Not Live Client Verified.** |
| 14.1 Wardrobe — Inventory Rendering | Payload layout verified against 28 frames; client rendering UNVERIFIED | Source Verified + Capture-Observed |
| 14.1 Wardrobe — Unequip Persistence | BROKEN, root cause CONFIRMED, fix not implemented (needs DB-1) | Source Verified; runtime-consistent; per-item provenance UNKNOWN |
| 14.2 Purchase Success | WORKS (50 successes; 5 refusals: 3 reason 37, 2 reason 4) | Capture-Observed |
| 14.2 Purchase Limit | enforcement CONFIRMED; the over-limit successes are LIKELY a live-data gap, not a code gap | Source Verified + Capture-Observed; the data half is BLOCKED on SHOP-LIMIT-1 |
| 14.2 Limit counter (UI 0/3) | BROKEN, CONFIRMED, unfixed (needs SHOP-LIMIT-2) | Source Verified + Capture-Observed |
| 14.3 Farm / Park | **BLOCKED — Owner Decision** | n/a |
| 14.4 Daily check-in — Routing | REPAIRED and now observed live (3 connections on wire 1731) | Resolver Verified + Capture-Observed |
| 14.4 Daily check-in — Claim | **BLOCKED** — reward data missing | n/a |
| 14.4 Daily check-in — Live rendering | **UNVERIFIED** | n/a |
| 14.6 Shu transformation | **BLOCKED — Owner Decision** (collision), root cause CONFIRMED | Source Verified + Capture-Observed + Resolver Verified |
| 14.5 Events | **NOT STARTED — BLOCKED** | n/a |
| "The project is playable" | **NOT CLAIMED** | — |
